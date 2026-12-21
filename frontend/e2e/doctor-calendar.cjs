// Only run against the disposable local cluster on 15439 and mock backend on 18084.
// All browser API calls are routed away from the original application.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const { chromium } = require('playwright')
const bcrypt = require('bcryptjs')
const api = 'http://127.0.0.1:18084/api/v1'
const profile = '/doctors/me/profile'
const password = randomBytes(20).toString('hex') + 'Aa!'
const suffix = randomBytes(4).toString('hex')
const email = n => 'fixture' + n + suffix + '@example.test'
const sql = input => execFileSync(process.env.PSQL, ['-X','-w','-h','127.0.0.1','-p','15439',
  '-U','postgres','-d','mediqueue_db','-Atq','-v','ON_ERROR_STOP=1'], {input, encoding:'utf8', stdio:'pipe'}).trim()
let stage = 'prepare synthetic records'

async function call(path, token, status, body, method = body ? 'PUT' : 'GET') {
  const res = await fetch(api + path, {method, headers:{'Content-Type':'application/json',
    ...(token && { Authorization:'Bearer ' + token })}, body: JSON.stringify(body), redirect:'error'})
  assert.equal(res.status, status, method + ' ' + path + ' returned ' + res.status + ', expected ' + status)
  if (status === 200 && path === profile) assert.match(res.headers.get('cache-control'), /no-store/)
  return res.json().catch(() => null)
}
async function login(n) {
  return (await call('/auth/login', null, 200, {identifier:email(n),password}, 'POST')).accessToken
}
async function run() {
  assert.equal(sql('select inet_server_port()'), '15439')
  const hash = bcrypt.hashSync(password, 10)
  const number = String(Math.floor(Math.random()*1e7)).padStart(7,'0')

  const hospitalId = Number(sql("insert into hospitals(registration_number,name,hospital_type,phone,address_line,city,state,pincode,is_verified) values ('"+suffix+"','Test Clinic "+suffix+"','CLINIC','1234567890','Street','Test','Test','123456',true) returning id"))
  const ids = {}
  for (const n of [1,2,3,4]) {
    const userId = sql("insert into users(email,phone,password_hash,role,email_verified_at,is_verified) values ('"+email(n)+"','+911"+n+number+"','"+hash+"','"+(n<3?'DOCTOR':'PATIENT')+"',now(),true) returning id")
    ids[n] = Number(sql(n<3 ?
      "insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification) values ("+userId+","+hospitalId+",'LIC"+suffix+n+"','Test Physician "+n+"','Cardiology','OPD','MD') returning id" :
      "insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender) values ("+userId+",'MID-"+suffix+"-"+n+"','Test Patient','2000-01-01','OTHER') returning id"))
  }
  const token = await login(1), other = await login(2), patient = await login(3), second = await login(4)
  const date = offset => new Date(Date.now()+330*60000+offset*86400000).toISOString().slice(0,10)
  const day = date(2), doctorId = ids[1]
  const schedule = '/doctors/me/schedule', calendar = '/doctors/me/calendar?start='+day+'&days=7'
  const slots = d => call('/appointments/availability?hospitalId='+hospitalId+'&doctorId='+doctorId+'&date='+d,patient,200)
  const booking = {hospitalId,doctorId,patientId:ids[3],appointmentDate:day,slotTime:'09:00'}
  const book = (patch,status=400) => call('/appointments',patient,status,{...booking,...patch},'POST')
  stage = 'ownership and validation'
  await call(profile,null,401)
  await call(profile,patient,403)
  await call(calendar,patient,403)
  const directory = await call('/doctors/hospital/'+hospitalId+'/available',patient,200)
  assert.ok(directory.length && directory.every(d=>!('userId' in d)))
  await call('/doctors/'+doctorId+'/availability',other,403,{value:false},'PATCH')
  const original = (await call(calendar,token,200)).schedule
  await call(schedule,patient,403,original)
  await call(schedule,other,400,{...original,doctorId})
  for (const invalid of [{doctorId},{medicalLicenseNo:'fake'},{fullName:'fake'},{qualification:'fake'},
    {isVerified:true},{hospitalId},{consultationFee:-1},{photo:'data:image/png;base64,YWJj'},
    {photo:'data:image/svg+xml;base64,YWJj'},{photo:'data:image/jpeg;base64,'+'A'.repeat(1398112)}])
    await call(profile,token,400,{consultationFee:1,...invalid})
  console.log('PASS access, protected credentials, fee and photo validation')
  stage = 'calendar changes'
  const hours = {start:'09:00',end:'11:00',minutes:20,breaks:[{start:'09:35',end:'10:00'}]}
  const proposed = {...original,types:['REGULAR_OPD','FOLLOW_UP'],dates:[
    {date:day,kind:'CUSTOM',hours},{date:date(3),kind:'HOLIDAY'},{date:date(4),kind:'LEAVE'},
    {date:date(0),kind:'CUSTOM',hours:{start:'00:00',end:'01:00',minutes:5,breaks:[]}}]}
  await call(schedule,token,400,{...proposed,dates:[...proposed.dates,proposed.dates[0]]})
  await call(schedule,token,400,{...original,dates:[{date:day,kind:'CUSTOM',hours:{...hours,breaks:[...hours.breaks,...hours.breaks]}}]})
  await call(schedule,token,400,{...original,week:[original.week[0],original.week[0]]})
  const current = await call(schedule,token,200,proposed)
  await call(schedule,token,409,original)
  assert.equal((await call(calendar,other,200)).schedule.revision,0)
  const open = async d => (await slots(d)).map(t=>t.slice(0,5))
  assert.deepEqual(await open(day),['09:00','10:00','10:20','10:40'])
  for (const d of [date(3),date(4)]) {
    assert.deepEqual(await open(d),[])
    await book({appointmentDate:d})
  }
  for (const invalid of [{slotTime:null},{slotTime:'09:20'},{slotTime:'09:40'},{slotTime:'10:01'},
      {slotTime:'09:00:00.123'},{appointmentType:'TELECONSULT'},{appointmentDate:date(-1)},
      {appointmentDate:date(0),slotTime:'00:00'}]) await book(invalid)
  console.log('PASS date overrides, stale edits, overlap, holiday, leave, break, past and off-grid checks')
  stage = 'concurrent booking and appointment protection'
  const race = await Promise.all([patient,second].map(async (jwt,i)=>fetch(api+'/appointments',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt},
    body:JSON.stringify({...booking,patientId:ids[i+3]})})))
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409])
  const winner = race.findIndex(r=>r.status===201)
  const owner = winner ? second : patient
  const appt = '/appointments/'+(await race[winner].json()).id
  assert.ok(!(await open(day)).includes('09:00'))
  const statuses = (await call(calendar,token,200)).days[0].slots.map(s=>s.status)
  assert.deepEqual(statuses.slice(0,4),['Booked','Blocked','Blocked','Available'])
  await call(schedule,token,409,{...current,dates:[{date:day,kind:'LEAVE'}]})
  await call(schedule,token,409,{...current,dates:[]})
  await call(schedule,token,409,{...current,types:['FOLLOW_UP']})
  await call(appt+'/reschedule',owner,400,{appointmentDate:date(3),slotTime:'10:00'},'PATCH')
  await call(appt+'/reschedule',owner,200,{appointmentDate:day,slotTime:'10:20'},'PATCH')
  assert.deepEqual(await open(day),['09:00','10:00','10:40'])
  await call(appt+'/cancel',owner,200,undefined,'PATCH')
  assert.ok((await open(day)).includes('10:20'))
  console.log('PASS concurrent 201/409, protected visits, reschedule and cancellation')
  stage = 'browser load'
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    const page = await browser.newPage({viewport:{width:1366,height:850}})
    page.setDefaultTimeout(12000)
    await page.route('**/*',async route=>{
      const url = new URL(route.request().url())
      if(url.origin !== 'http://localhost:5173') return route.abort()
      if(!url.pathname.startsWith('/api/')) return route.continue()
      const response=await route.fetch({url:'http://127.0.0.1:18084'+url.pathname+url.search,maxRedirects:0})
      return route.fulfill({response})
    })
    await page.goto('http://localhost:5173/login',{waitUntil:'domcontentloaded'})
    const openProfile = async jwt => {
      await page.evaluate(t=>sessionStorage.setItem('madeasi_auth_token',t),jwt)
      await page.goto('http://localhost:5173/profile',{waitUntil:'domcontentloaded'})
      await page.getByRole('button',{name:'Edit profile'}).waitFor()
    }
    await openProfile(token)
    const click = name => page.getByRole('button',{name,exact:true}).click()
    const field = key => page.locator('[name="'+key+'"]')
    const fit = async () => assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const save = async () => {
      await click('Save changes')
      await page.getByText('Profile saved successfully.').waitFor()
    }
    await fit()

    await click('Edit profile')
    await field('biography').fill('Discard')
    await click('Cancel')
    assert.equal(await page.getByText('Discard').count(),0)
    await page.setViewportSize({width:375,height:812})
    await click('Edit profile')
    await field('biography').fill('Synthetic introduction')
    await field('languages').fill('English, Hindi')
    await field('consultationFee').fill('230.50')
    const upload = async type => {
      const encoded=await page.evaluate(mime=>{
        const c=document.createElement('canvas')
        c.width=c.height=48
        const g=c.getContext('2d')
        g.fillStyle=mime==='image/png'?'teal':'blue'
        g.fillRect(0,0,48,48)
        return c.toDataURL(mime).split(',')[1]
      },type)
      await page.locator('input[type=file]').setInputFiles({name:'sample.'+type.split('/')[1],mimeType:type,buffer:Buffer.from(encoded,'base64')})
    }
    await upload('image/png')
    await page.getByText('Remove photo').waitFor()
    await save()
    await fit()

    const card = () => call('/doctors/'+doctorId+'/profile',patient,200)
    const first = await card()
    assert.equal(await page.getByRole('progressbar').getAttribute('value'),'100')
    assert.ok(first.details.photo.startsWith('/9j/'))
    assert.equal(first.consultationFee,230.5)
    for (const key of ['email','phone','userId','isVerified','schedule']) assert.ok(!(key in first))
    assert.equal((await call(profile,other,200)).details.photo,null)
    await page.reload()
    await page.getByText('Synthetic introduction').waitFor()
    await click('Edit profile')
    await upload('image/jpeg')
    await save()
    assert.notEqual((await card()).details.photo,first.details.photo)
    await click('Edit profile')
    await click('Remove photo')
    await save()
    assert.equal((await card()).details.photo,null)
    console.log('PASS profile cancel, save, persistence, private projection, photo upload, replacement and removal')
    stage = 'mobile calendar'
    await page.getByLabel('Calendar date').fill(day)
    await page.getByText(/^custom$/i).waitFor()
    await click('Week')
    await page.locator('section').filter({hasText:'Availability · IST'}).locator('h3').nth(6).waitFor()
    await fit()
    await page.setViewportSize({width:1366,height:850})
    await fit()
    await page.setViewportSize({width:375,height:812})
    await click('Day')
    await page.getByText(/^custom$/i).waitFor()
    await click('Edit schedule')
    await click('Mon')
    await page.getByRole('button',{name:'Add break'}).first().click()
    await page.getByLabel('Visit length').first().fill('15')
    await fit()
    await click('Save schedule')
    await page.getByText('Schedule saved.').waitFor()
    assert.equal((await call(calendar,token,200)).schedule.week.find(w=>w.day===1).hours.minutes,15)
    await click('Edit schedule')
    await page.getByLabel('Override date').fill(date(5))
    await page.getByRole('combobox',{name:'Availability'}).selectOption('LEAVE')
    await click('Save schedule')
    await page.getByText('Schedule saved.').waitFor()
    assert.deepEqual(await open(date(5)),[])
    const saved = (await call(calendar,token,200)).schedule
    await call(schedule,token,200,{...saved,dates:[
      ...saved.dates.filter(d=>d.date!==date(0)),{date:date(0),kind:'LEAVE'},{date:date(1),kind:'HOLIDAY'}
    ]})
    const patientCalendar = '/doctors/hospital/'+hospitalId+'/calendar?doctorId='+doctorId
    await call(patientCalendar,token,403)
    const week = await call(patientCalendar,patient,200)
    assert.deepEqual(week.days.slice(0,3).map(d=>d.status),['On Leave','Holiday','Available'])
    assert.equal(week.next.slice(0,16),day+'T09:00')
    assert.ok(!/patientId|reason|breaks|schedule|userId|phone|email|appointmentId/i.test(JSON.stringify(week)))
    console.log('PASS desktop and mobile, weekly hours, break editing, daily and weekly calendar')
    stage = 'patient booking screen'
    await page.evaluate(t=>sessionStorage.setItem('madeasi_auth_token',t),patient)
    await page.goto('http://localhost:5173/dashboard/patient')
    const form = page.locator('form').filter({hasText:'Confirm Appointment'})
    await form.locator('select').nth(0).selectOption(String(hospitalId))
    await form.getByRole('button',{name:/Test Physician 1.*On Leave/}).click()
    await form.getByText('Today · On Leave').nth(1).waitFor()
    assert.ok(await form.getByRole('button',{name:'Confirm Appointment'}).isDisabled())
    await form.getByRole('button',{name:/Next available/}).click()
    await page.getByText('Synthetic introduction').waitFor()
    await click('10:40')
    await fit()
    await click('Confirm Appointment')
    await page.getByText(/Appointment booked/).first().waitFor()
    assert.ok(!(await open(day)).includes('10:40'))
    assert.ok(!(await call(patientCalendar,second,200)).days[2].available.some(t=>t.startsWith('10:40')))
    await click('Reschedule')
    await page.locator('select').filter({hasText:'Choose slot'}).selectOption({label:'10:20'})
    await click('Save Slot')
    await page.getByText(/Appointment rescheduled to/).waitFor()
    await page.getByRole('button',{name:'10:40'}).waitFor()
    await click('Cancel')
    await page.getByText('Appointment cancelled and slot released.').waitFor()
    await page.getByRole('button',{name:'10:20'}).waitFor()
    console.log('PASS patient card, booking, rescheduling and cancellation against the edited calendar')
  } finally {await browser.close()}
}
run().catch(err=>{
  console.error('Failed at',stage,err.name,err.message.split('\n')[0].slice(0,120),err.stack.split('\n').find(l=>l.includes('doctor-calendar.cjs:')))
  process.exitCode=1
})
