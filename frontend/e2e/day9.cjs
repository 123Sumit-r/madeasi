// Docker-only extension of the four-role browser suite. No host PostgreSQL connection.
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {setTimeout: sleep} = require('node:timers/promises')

async function measure(name, n, concurrency, request) {
  for (let i = 0; i < 5; i++) await request()
  const samples = []
  const start = performance.now()
  await Promise.all(Array.from({length: concurrency}, async () => {
    for (let i = 0; i < n / concurrency; i++) {
      const t = performance.now()
      await request()
      samples.push(performance.now() - t)
    }
  }))
  const elapsed = performance.now() - start
  samples.sort((a,b) => a-b)
  const quantile = p => samples[Math.ceil(n*p)-1].toFixed(2)
  console.log(JSON.stringify({name,n,concurrency,ms:elapsed.toFixed(2),min:quantile(1/n),p50:quantile(.5),p99:quantile(.99),
    p95:quantile(.95),atLeast300ms:samples.filter(t=>t>=300).length,max:quantile(1),rps:(1000*n/elapsed).toFixed(2)}))
}

module.exports = (project, db) => {
  const day10 = project.startsWith('mqday10-')
  assert.match(project, /^mqday(9|10)-[a-f0-9]{8,16}$/)
  assert.equal(db, day10 ? 'mq_d10_ui_' + project.slice(8) : 'mq_d9_ui_' + project.slice(7))
  const docker = (args, input) => execFileSync('docker', ['--context','desktop-linux', ...args],
    {encoding:'utf8', input, stdio:'pipe', timeout:60000}).trim()
  const services = ['postgres','ai-service','backend','frontend']
  const names = services.map(service => project+'-'+service+'-1')
  const inspect = () => JSON.parse(docker(['inspect', ...names]))
  const containers = inspect()
  for (const [i,c] of containers.entries()) {
    assert.equal(c.Config.Labels['com.docker.compose.project'], project)
    assert.equal(c.Config.Labels['com.docker.compose.service'], services[i])
    assert.equal(c.State.Health.Status,'healthy')
  }
  assert.ok(containers[0].Mounts.some(m => m.Name === project+'_postgres_data'
    && m.Destination === '/var/lib/postgresql/data'))
  assert.ok(containers[2].Config.Env.includes('DB_URL=jdbc:postgresql://postgres:5432/'+db))
  assert.deepEqual(containers[3].NetworkSettings.Ports['8081/tcp'],[{HostIp:'127.0.0.1',HostPort:'5173'}])
  const sql = input => docker(['exec','-i',containers[0].Id,'psql','-X','-w','-U','mq_init',
    '-d',db,'-v','ON_ERROR_STOP=1','-qAt'], input+'\n')
  assert.equal(sql('select current_database()'), db)

  async function restart() {
    const before = performance.now()
    const fingerprint = () => sql(`
      select md5(string_agg(row_to_json(a)::text,',' order by id)) from appointments a;
      select md5(string_agg(row_to_json(t)::text,',' order by id)) from ai_triage_logs t;
      select count(*) from users;
    `)
    const saved = fingerprint()
    assert.match(saved,/^[a-f0-9]{32}\r?\n[a-f0-9]{32}\r?\n4$/)
    const ids = containers.map(c=>c.Id)
    docker(['stop', ids[3], ids[2]])
    docker(['restart', ids[0],ids[1]])
    for (const i of [0,1,2,3]) {
      if (i >= 2) docker(['start',ids[i]])
      const deadline = Date.now()+90000
      while (docker(['inspect','-f','{{.State.Health.Status}}',ids[i]]) !== 'healthy') {
        assert.ok(Date.now()<deadline, services[i]+' failed to recover')
        await sleep(1000)
      }
    }
    assert.equal(fingerprint(),saved)
    console.log('Restart and persistence verified in seconds',((performance.now()-before)/1000).toFixed(2))
  }

  async function verify({api,origin,email,password,date,step}) {
    step('security controls through Nginx')
    const login = role => api('auth/login',{identifier:email(role),password},null,200)
    const patient = (await login('patient')).accessToken
    const doctor = (await login('doctor')).accessToken
    const me = await api('auth/me',null,patient,200)
    assert.equal(me.role,'PATIENT')
    assert.ok(!('passwordHash' in me || 'password' in me))
    assert.equal(sql("select count(*) from users where password_hash like '$2%'"),'4')
    await api('auth/me',null,'invalid',401)
    await api('auth/login',{identifier:email('patient'),password:password+'X'},null,401)
    for (const role of ['SYSTEM_ADMIN','LAB_STAFF']) {
      await api('auth/register',{email:email('blocked'),phone:'+919000000006',role,password},null,400)
    }
    await api('audit-logs/action/VIEW',null,patient,403)
    const preflight = from => fetch(origin+'/api/v1/auth/me',{
      method:'OPTIONS',redirect:'error',headers:{Origin:from,'Access-Control-Request-Method':'GET',
        'Access-Control-Request-Headers':'authorization'}})
    const allowed = await preflight(origin)
    assert.equal(allowed.status,200)
    assert.equal(allowed.headers.get('access-control-allow-origin'),origin)
    const denied = await preflight('https://untrusted.invalid')
    assert.equal(denied.status,403)
    assert.equal(denied.headers.get('access-control-allow-origin'),null)
    const [hospitalId,doctorId,patientId] = sql('select hospital_id,doctor_id,patient_id from appointments limit 1').split('|')
    const queue = 'appointments/queue?hospitalId='+hospitalId+'&doctorId='+doctorId+'&date='+date
    await api(queue,null,patient,403)
    const all = async () => {
      const rows = await api(queue+'&activeOnly=false',null,doctor,200)
      assert.deepEqual(rows.map(r=>r.status).sort(),['CANCELLED','COMPLETED','NO_SHOW'])
    }
    await all()
    assert.equal((await api(queue,null,doctor,200)).length,0)
    const assessment = async () => {
      const result = await api('ai-triage/assess',{patientId:Number(patientId), symptoms:'Mild headache',
        ageGroup:'ADULT',durationDays:1,severitySelfRating:2},patient)
      assert.ok(result.aiServiceAvailable === true && result.fallbackUsed === false && result.disclaimer)
    }
    step('bounded performance run')
    await measure('SPA',80,4,async () => {
      const r = await fetch(origin+'/login',{redirect:'error'})
      assert.equal(r.status,200)
      assert.ok((await r.text()).includes('id="root"'))
    })
    await measure('identity',80,4,async () => {
      assert.equal((await api('auth/me',null,patient,200)).id,me.id)
    })
    await measure('doctor queue',80,4,all)
    await measure('patient profile',80,4,async () => {
      const profile = await api('patients/'+patientId,null,patient,200)
      assert.equal(profile.userId,me.id)
    })
    // Use two other dates so the three closed records remain a stable queue sample.
    const futureDate = days => new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10)
    let slot = 0
    await measure('booking',20,1,async () => {
      const i = slot++
      const time = String(9+Math.floor((i%16)/2)).padStart(2,'0')+(i%2 ? ':30' : ':00')
      const row = await api('appointments',{
        patientId:Number(patientId),doctorId:Number(doctorId),hospitalId:Number(hospitalId),
        appointmentDate:futureDate(1+Math.floor(i/16)),slotTime:time,
        appointmentType:'REGULAR_OPD',chiefComplaint:'Synthetic timing check'
      },patient)
      assert.equal(row.status,'WAITING')
      assert.equal(row.tokenNumber,1+i%16)
    })
    await measure('active queue',80,4,async () => {
      const rows = await api(queue.replace(date,futureDate(1)),null,doctor,200)
      assert.equal(rows.length,16)
      assert.ok(rows.every((row,i)=>row.tokenNumber===i+1 && row.status==='WAITING'))
    })
    await measure('live triage',20,2,assessment)
    await measure('login',10,1,async () => assert.equal((await login('patient')).user.id,me.id))
    step('fractional slot validation')
    const invalid = {appointmentDate:futureDate(1),slotTime:'10:00:00.500'}
    await api('appointments',{...invalid,patientId:Number(patientId),doctorId:Number(doctorId),
      hospitalId:Number(hospitalId),appointmentType:'REGULAR_OPD'},patient,400)
    const first = (await api(queue.replace(date,futureDate(1)),null,doctor,200))[0]
    const rejected = await fetch(origin+'/api/v1/appointments/'+first.id+'/reschedule',{
      method:'PATCH', redirect:'error', headers:{'Content-Type':'application/json',Authorization:'Bearer '+patient},
      body:JSON.stringify(invalid)
    })
    assert.equal(rejected.status,400)
    const unchanged = await api('appointments/'+first.id,null,patient,200)
    assert.equal(unchanged.appointmentDate,invalid.appointmentDate)
    assert.equal(unchanged.slotTime,first.slotTime)
    assert.equal(unchanged.status,'WAITING')
    // Three browser visits, five warm-up bookings and twenty timed bookings.
    // Triage has one browser assessment and the same warm-up and sample sizes.
    const counts = sql('select (select count(*) from appointments), (select count(*) from ai_triage_logs)')
    assert.equal(counts,'28|26','Unexpected persisted fixture counts before restart')
    console.log('Verified 28 appointments and 26 assessments before restart')
    step('restart and durable data')
    await restart()
    await all()
    assert.equal((await api(queue.replace(date,futureDate(1)),null,doctor,200)).length,16)
    assert.equal((await login('patient')).user.id,me.id)
    await assessment()
    console.log('Post-restart queue, login and live triage passed')
  }
  return {sql,verify,measure}
}

