// Requires an isolated, schema-only QA database with pgcrypto, mock mail and the local profile.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { randomBytes, randomInt } = require('node:crypto')
const { chromium } = require('playwright')
const fs = require('node:fs')

const db = process.env.RECEPTION_QA_DB
assert.match(db || '', /^madeasi_(?:reception|checkup)_qa_[0-9]+$/)
assert.notEqual(db,'madeasi_reception_qa_29181229','Never seed the genuine Test Mode acceptance database from fixture tests')
const port = Number(process.env.QA_BACKEND_PORT || 18128)
const base = `http://127.0.0.1:${port}/api/v1`

const sql = (input) =>
  execFileSync(
    'C:/Program Files/PostgreSQL/17/bin/psql.exe',
    ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-U', 'postgres', '-d', db],
    { input, encoding: 'utf8', env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD } }
  ).trim()

const key = randomBytes(7).toString('hex')
const password = randomBytes(24).toString('hex')
const phone = () => String(randomInt(7000000000, 9999999999))
const contact = phone()
const email = (role) => `${role}${key}@example.test`
const user = (name, role, number = phone()) =>
  Number(
    sql(`insert into users(email,phone,role,is_verified,email_verified_at,password_hash)
      values('${email(name)}','${number}','${role}',true,now(),crypt('${password}',gen_salt('bf',10))) returning id`)
  )

// Measure client elapsed time through response body receipt. Keep only aggregate
// timings and status counts, never request bodies, headers or identifiers.
const samples=new Map()
async function api(token, path, body, status = 200, method = body ? 'POST' : 'GET', metric) {
  const start=performance.now()
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  if(metric){
    if(!samples.has(metric)) samples.set(metric,[])
    samples.get(metric).push({ms:performance.now()-start,status:response.status})
  }
  if (![status].flat().includes(response.status)) {
    throw Error(`${path} HTTP ${response.status}`)
  }
  return text ? JSON.parse(text) : null
}

async function run() {
  const ownerId = user('owner', 'HOSPITAL_ADMIN')
  const h = Number(
    sql(`insert into hospitals(admin_user_id,registration_number,name,hospital_type,phone,address_line,city,state,pincode,
      is_verified,application_status,status_at,submitted_at) values(${ownerId},'CHK${key}','Apex General ${key}','CLINIC','${phone()}',
      'Sector 62','Noida','UP','201301',true,'APPROVED',now(),now()) returning id`)
  )
  const du = user('doctor', 'DOCTOR')
  const pu = user('patient', 'PATIENT', contact)
  const pid = Number(
    sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender,allergies_summary,chronic_conditions)
      values(${pu},'MID${key}','Synthetic Checkup Patient','1996-05-12','MALE','Synthetic penicillin allergy','Synthetic mild asthma') returning id`)
  )
  const d = Number(
    sql(`insert into doctor_applications(user_id,full_name,status,authority,registration,registered_year)
      values(${du},'Synthetic Clinician','APPROVED','NMC','NMC-${key}',2014);
      insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification)
      values(${du},${h},'LIC-${key}','Synthetic Clinician','General Medicine','OPD','MBBS, MD') returning id`)
  )
  const schedule = {
    revision: 1,
    types: ['REGULAR_OPD'],
    dates: [],
    week: Array.from({ length: 7 }, (_, i) => ({
      day: i + 1,
      hours: { start: '00:00', end: '23:59', minutes: 5, breaks: [] },
    })),
  }
  sql(`insert into doctor_profile_details(doctor_id,schedule) values(${d},'${JSON.stringify(schedule)}')`)

  const adminToken = (await api(null, '/auth/login', { identifier: email('owner'), password })).accessToken
  const patientToken = (await api(null, '/auth/login', { identifier: email('patient'), password })).accessToken
  const deskCreated = await api(
    adminToken,
    `/hospital-admin/${h}/receptionists`,
    { fullName: 'Desk Operator', phone: phone(), email: email('desk') },
    201
  )
  const deskToken = (
    await api(null, '/auth/login', {
      identifier: email('desk'),
      password: deskCreated.temporaryPassword,
      newPassword: password,
    })
  ).accessToken

  const login=async role=>(await api(null,'/auth/login',{identifier:email(role),password})).accessToken
  const doctor=await login('doctor')
  const people=[{role:'patient',token:patientToken,pid,contact}]
  for(const role of ['B','C','D','E']) {
    const contact=phone()
    if(role==='E'){
      const madeasiHealthId='MID-'+Array.from({length:3},()=>randomInt(1000,10000)).join('-')
      await api(null,'/auth/register',{phone:contact,email:email(role),password,role:'PATIENT',
        patient:{madeasiHealthId,fullName:'Synthetic Patient E',dateOfBirth:'1990-01-01',gender:'OTHER'}},201)
      // The QA mail provider never delivers verification links. Mark only this
      // newly registered synthetic account verified in the disposable fixture.
      const uid=Number(sql(`update users set email_verified_at=now(),is_verified=true where email='${email(role).toLowerCase()}' returning id`))
      assert.ok(uid>0)
      const token=await login(role)
      const profile=await api(token,'/patients/user/'+uid)
      assert.equal(profile.madeasiHealthId,madeasiHealthId)
      const found=await api(token,'/search/hospitals?q='+key)
      assert.ok(found.content.some(v=>v.id===h))
      assert.ok((await api(token,'/search/doctors?hospitalId='+h)).content.some(v=>v.id===d))
      people.push({role,token,pid:profile.id,contact})
      console.log('PASS synthetic patient registration, Health ID, mock verification fixture, login and hospital/doctor discovery')
      continue
    }
    const uid=user(role,'PATIENT',contact)
    const pid=Number(sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender)
      values(${uid},'MID${role}${key}','Synthetic Patient ${role}','1990-01-01','OTHER') returning id`))
    people.push({role,token:await login(role),pid,contact})
  }
  const [A,B,C,D,E]=people
  if(process.env.DAY29_FIXTURE==='1') return require('./day29-billing.cjs')({
    A,B,C,D,E,doctor,adminToken,deskToken,h,d,api,sql,db,base,port,key,user,login,phone,email,password,samples
  })
  const today=(await api(deskToken,'/reception')).date
  const slots=(await api(deskToken,'/reception/doctors/'+d+'/slots')).times.slice(1,9)
  assert.equal(slots.length,8)
  const settings='/hospital-admin/'+h+'/policy'
  const policy={lateArrivalGraceMins:0,allowLateCheckIn:true,releaseNoShowSlot:true,noShowCutoffMins:5,
    queue:{arrivalBuffer:15,reminderLead:5,allowSkip:true,reinsertion:'AFTER_WAITING',walkIns:'AVAILABLE_SLOTS',
      significantDelay:5,minutes:[45,15],ahead:[3,1],checkInGrace:0}}
  assert.equal((await api(adminToken,settings)).queue.arrivalBuffer,null)
  await api(adminToken,settings,policy,200,'PUT')
  const updates=p=>api(p.token,'/patients/me/emergency-updates')
  const view=async p=>(await updates(p)).positions.find(v=>v.appointment===p.id)
  const book=(p,slotTime,appointmentDate=today)=>api(p.token,'/appointments',
    {hospitalId:h,doctorId:d,patientId:p.pid,appointmentDate,slotTime,priorityLevel:1,tokenNumber:992},201)
  for(const [index,p] of people.entries()) {
    const a=await book(p,slots[index])
    assert.equal(a.tokenNumber,index+1)
    assert.equal(a.priorityLevel,3)
    assert.equal(a.checkedInAt,null)
    Object.assign(p,{id:a.id,label:a.queueToken})
    const own=await updates(p)
    assert.equal(own.positions.length,1)
    assert.equal(own.positions[0].state,'VIRTUAL_WAITING')
    assert.equal(own.positions[0].ahead,index)
    assert.equal(own.positions[0].serving,null)
    assert.ok(own.positions[0].estimated)
    assert.ok(!JSON.stringify(own.positions).includes('MID'))
    assert.ok(own.notices.some(n=>n.messageBody?.includes(a.queueToken)))
  }
  const next='/reception/doctors/'+d+'/next'
  const arrive=async p=>{
    const booking={id:p.id,phone:p.contact}
    const match=await api(deskToken,'/reception/verify',booking)
    assert.equal(match.patient_id,p.pid)
    const ticket=await api(deskToken,'/reception/check-in',{booking,verified:true,patientId:p.pid,review:'Desk reviewed late arrival'},200,'POST','check-in')
    assert.equal(ticket.token,p.label)
    assert.equal((await view(p)).state,'WAITING')
  }
  const travel='/patients/me/queue/'+E.id+'/travel'
  await api(A.token,travel,{minutes:10},400,'PUT')
  await api(E.token,travel,{minutes:60},200,'PUT')
  const plan=await view(E)
  assert.equal(Date.parse(plan.estimated+'Z')-Date.parse(plan.arriveBy+'Z'),15*60000)
  assert.equal(Date.parse(plan.arriveBy+'Z')-Date.parse(plan.leaveBy+'Z'),60*60000)
  await api(A.token,'/reception/check-in',{verified:true,booking:{id:A.id,phone:A.contact},patientId:A.pid},403)
  await api(A.token,'/appointments/'+A.id+'/status',{status:'WAITING'},403,'PATCH')
  await api(doctor,'/consultations/'+A.id+'/start',{},400)
  await api(E.token,'/appointments/'+A.id,undefined,403)
  await api(E.token,next,{},403)
  await api(deskToken,next,{},400)
  assert.equal((await api(deskToken,'/reception/online-search',{query:slots[2].slice(0,5)}))[0].id,C.id)
  const future=sql("select (now() at time zone 'Asia/Kolkata')::date+1")
  const contest=sql("select (now() at time zone 'Asia/Kolkata')::date+9")
  const contested=p=>({hospitalId:h,doctorId:d,patientId:p.pid,appointmentDate:contest,slotTime:'11:00'})
  await api(E.token,'/appointments',{...contested(E),slotTime:'11:01'},400)
  await api(E.token,'/appointments',{...contested(E),appointmentDate:today,slotTime:'00:00'},400)
  const race=await Promise.all(people.flatMap(p=>[p,p]).map(async p=>({p,
    result:await api(p.token,'/appointments',contested(p),[201,400,409],'POST','slot-race')})))
  const winners=race.filter(r=>r.result.id && r.result.queueToken)
  assert.equal(winners.length,1)
  const winner=winners[0]
  assert.equal(sql(`select count(*) from appointments where appointment_date='${contest}' and doctor_id=${d}`),'1')
  assert.equal(sql('select count(*) from queue_history where appointment_id='+winner.result.id),'1')
  await api(winner.p.token,'/appointments/'+winner.result.id+'/cancel',null,200,'PATCH')
  const readers=async rounds=>{
    for(let i=0;i<rounds;i++) await Promise.all(people.flatMap(p=>[
      api(p.token,'/search/hospitals?q='+key,undefined,200,'GET','hospital-search').then(page=>assert.ok(page.content.some(x=>x.id===h))),
      api(p.token,'/patients/me/emergency-updates',undefined,200,'GET','patient-snapshot').then(page=>{
        assert.ok(page.positions.every(v=>v.appointment===p.id))
        assert.equal(new Set(page.notices.map(n=>n.id)).size,page.notices.length)
      })
    ]))
  }
  await readers(8)
  console.log('PASS ten same-slot attempts including repeated submissions, one booking and one token, invalid and expired slots rejected')
  // Repeat with fresh slots on the same warmed application and identical concurrency.
  for(const slotTime of ['11:05','11:10','11:15','11:20','11:25']){
    const tries=await Promise.all(people.flatMap(p=>[p,p]).map(async p=>({p,result:await api(p.token,
      '/appointments',{...contested(p),slotTime},[201,409],'POST','warm-slot-race')})))
    const accepted=tries.filter(t=>t.result.id && t.result.queueToken)
    assert.equal(accepted.length,1)
    await api(accepted[0].p.token,'/appointments/'+accepted[0].result.id+'/cancel',null,200,'PATCH')
  }
  assert.equal(sql(`select count(distinct queue_token) from appointments where appointment_date='${contest}' and doctor_id=${d}`),'6')
  console.log('PASS five warm races, one booking each, no reuse of previously cancelled tokens')
  // Keep the future visit outside the partial closure regardless of the time of this run.
  const futureSlot=['09:00','14:00','16:00','18:00'].find(time=>!slots.some(slot=>slot.startsWith(time)))
  const extra=await Promise.all([book(A,slots[0],future),book(E,futureSlot,future)])
  const otherUser=user('secondDoctor','DOCTOR')
  const otherDoctor=Number(sql(`
    insert into doctor_applications(user_id,full_name,status,authority,registration,registered_year)
      values(${otherUser},'Second Clinician','APPROVED','NMC','NMC2-${key}',2014);
    insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification)
      values(${otherUser},${h},'LIC2-${key}','Second Clinician','General Medicine','OPD','MBBS, MD') returning id`))
  sql(`insert into doctor_profile_details(doctor_id,schedule) values(${otherDoctor},'${JSON.stringify(schedule)}')`)
  const secondBooking=appointmentDate=>api(E.token,'/appointments',{
    hospitalId:h,doctorId:otherDoctor,patientId:E.pid,appointmentDate,slotTime:slots[7],
  },201)
  const later=await secondBooking(sql("select (now() at time zone 'Asia/Kolkata')::date+7"))
  const tomorrow=extra[1]
  const scheduledTravel='/patients/me/queue/'+tomorrow.id+'/travel'
  await api(A.token,scheduledTravel,{minutes:30},400,'PUT')
  await api(E.token,scheduledTravel,{minutes:1441},400,'PUT')
  await api(E.token,scheduledTravel,{minutes:2.5},400,'PUT')
  const dashboard=await updates(E)
  assert.equal(dashboard.positions.length,1)
  assert.deepEqual(dashboard.scheduled.map(v=>v.appointment),[tomorrow.id,later.id])
  assert.ok(dashboard.scheduled.every(v=>v.travel===null && v.ahead===undefined && v.serving===undefined))
  assert.equal(dashboard.nextClinicDay.slice(0,10),future)
  assert.equal(dashboard.providers[otherDoctor].arrivalBuffer,15)
  assert.match(dashboard.providers[otherDoctor].address,/Sector 62/)
  assert.ok(dashboard.providers[otherDoctor].phone)
  assert.equal(new Set(extra.map(x=>x.queueToken)).size,2)
  assert.equal((await updates(A)).positions.length,1)
  assert.equal((await api(deskToken,'/reception')).visits.length,5)
  const move='/appointments/'+extra[0].id
  const moved=await api(A.token,move+'/reschedule',{appointmentDate:future,slotTime:slots[3]},200,'PATCH')
  const replay=await api(A.token,move+'/reschedule',{appointmentDate:future,slotTime:slots[3]},200,'PATCH')
  assert.equal(replay.queueToken,moved.queueToken)
  assert.ok(!extra.some(v=>v.queueToken===moved.queueToken))
  await api(A.token,move+'/cancel',null,200,'PATCH')
  await api(doctor,move+'/priority',{emergencyPriority:true,priorityLevel:1},400,'PATCH')
  assert.equal(sql('select priority_level from appointments where id='+moved.id),'3')
  console.log('PASS retired queue entries cannot be reprioritized')
  assert.equal(sql('select count(distinct token) from queue_history where appointment_id='+moved.id),'2')
  console.log('PASS virtual tokens, patient privacy, concurrent bookings, future isolation, move and cancellation')

  const notice=(p,text)=>Number(sql(`select count(*) from notifications where appointment_id=${p.id} and message_body like '%${text}%'`))
  assert.equal(notice(E,'Recommended departure'),1)
  assert.equal(notice(moved,'Rescheduled'),1)
  assert.equal(notice(moved,'Appointment cancelled'),1)
  const pause=async paused=>api(deskToken,'/reception/doctors/'+d+'/queue-paused?paused='+paused,{})
  const skip=(skipped,status=200)=>api(deskToken,'/reception/'+C.id+'/skip?skipped='+skipped,{reason:'Reviewed at desk'},status)
  await skip(true,400)
  const browserTasks=async (browser,shot)=>{
    const signIn=async role=>{
      const page=await browser.newPage({viewport:{width:1366,height:960}})
      page.setDefaultTimeout(18000)
      await page.addInitScript(()=>{
        const Native=window.WebSocket
        window.WebSocket=class extends Native {
          constructor(...args){
            if(window.blockQueue) args[0]='ws://127.0.0.1:1/blocked'
            super(...args)
            window.queueSocket=this
            this.count=0
          }
          send(value){if(typeof value==='string' && value.startsWith('SUBSCRIBE') && value.includes('/user/queue/dashboard'))this.count++;super.send(value)}
        }
      })
      await page.goto('http://127.0.0.1:5173/login')
      await page.locator('#login-identifier').fill(email(role))
      await page.locator('#login-password').fill(password)
      await page.locator('button[type=submit]').click()
      await page.waitForFunction(()=>window.queueSocket?.count===1)
      return page
    }
    const patient=await signIn('E')
    const card=patient.getByRole('region',{name:'Live queue'})
    await card.getByText(E.label,{exact:true}).waitFor()
    const status=patient.getByRole('banner').getByRole('status')
    const clock=time=>new Date('2000-01-01T'+time+'Z').toLocaleTimeString('en-US',{
      timeZone:'UTC',hour:'numeric',minute:'2-digit',hour12:true,
    })
    const visit=a=>patient.locator('#visit-'+a.id)
    const expand=async a=>{
      const toggle=visit(a).getByRole('button',{name:'View Queue Tracking'})
      await toggle.waitFor()
      assert.equal(await toggle.getAttribute('aria-expanded'),'false')
      await toggle.click()
    }
    const scheduled=a=>patient.locator('#visit-'+a.id).getByRole('region',{name:'Scheduled queue'})
    for(const a of [tomorrow,later]){
      await visit(a).getByText('Token · '+a.queueToken,{exact:true}).waitFor()
      await expand(a)
      const region=scheduled(a)
      await region.getByText(a.queueToken,{exact:true}).waitFor()
      await region.getByText('Your queue will open on your appointment day.',{exact:true}).waitFor()
      await region.getByText('Waiting for queue information',{exact:true}).waitFor()
      await region.getByText(/On the day, visit reception/).waitFor()
      const date=new Date(a.appointmentDate+'T00:00:00Z').toLocaleDateString('en-GB',{
        timeZone:'UTC',day:'numeric',month:'short',year:'numeric',
      })
      await region.getByText(date+' · '+clock(a.slotTime)).waitFor()
      assert.doesNotMatch(await region.innerText(),/Pending|patients waiting before you|approximately/i)
      await region.getByText(/Plan to arrive 15 min/).waitFor()
    }
    const planned=scheduled(tomorrow)
    patient.once('dialog',dialog=>dialog.dismiss())
    await patient.locator('#visit-'+tomorrow.id).getByRole('button',{name:'Cancel',exact:true}).click()
    await planned.getByText(tomorrow.queueToken,{exact:true}).waitFor()
    await planned.getByText(/Check this page on your appointment day/).waitFor()
    await patient.locator('#visit-'+tomorrow.id).getByText('Hospital details').click()
    await visit(tomorrow).locator('details[open]').getByText(/Sector 62/).waitFor()
    await patient.locator('#visit-'+tomorrow.id).getByText('Hospital details').click()
    await planned.locator('summary').click()
    await planned.getByRole('button',{name:'30 min'}).click()
    assert.equal(await planned.getByLabel('Journey in minutes').inputValue(),'30')
    await planned.getByLabel('Journey in minutes').fill('27')
    await planned.getByRole('button',{name:'Save'}).click()
    await planned.getByText('Travel time saved').waitFor()
    await planned.getByText('Travel time · 27 min').waitFor()
    let outageCount=0
    await patient.route('**/api/v1/auth/me',route=>{
      outageCount++
      return outageCount===1?route.fulfill({status:503,json:{message:'Temporary outage'}}):route.continue()
    })
    await patient.reload()
    await card.getByText(E.label,{exact:true}).waitFor()
    assert.ok(outageCount>=2)
    await patient.unroute('**/api/v1/auth/me')
    console.log('PASS session restore after temporary 503 during reload without rebooking')
    await expand(tomorrow)
    await expand(later)
    await planned.getByText('Travel time · 27 min').waitFor()
    await scheduled(later).getByText('Travel time · Add minutes').waitFor()
    await card.getByText('Travel time · 60 min').waitFor()
    assert.equal((await updates(E)).scheduled.find(v=>v.appointment===tomorrow.id).travel,27)
    console.log('PASS future plans, separate doctors, no fabricated positions, authorized travel persistence and reload')
    const connected=()=>status.filter({hasText:'Live Updates Connected'}).waitFor({timeout:35000})
    await connected()
    const timer=card.getByRole('timer')
    const outage='**/patients/me/emergency-updates*'
    await patient.route(outage,route=>route.fulfill({status:503,json:{message:'QA outage'}}))
    await patient.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await status.filter({hasText:'Updates unavailable'}).waitFor()
    await card.getByText(E.label,{exact:true}).waitFor()
    assert.equal(await timer.count(),0)
    await patient.unroute(outage)
    await patient.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await connected()
    console.log('PASS cancellation dismissed, REST 503 retains stale token and suppresses countdown, visibility recovery')
    await card.getByText(/hasn't started consultations yet/).waitFor()
    assert.equal(await timer.count(),0)
    await patient.setViewportSize({width:1366,height:1150})
    await patient.locator('#my-appointments').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
    await shot(patient,'multiple')
    await card.screenshot({path:'docs/day-28.2/same-day.png'})
    await planned.screenshot({path:'docs/day-28.2/future.png'})
    await patient.evaluate(()=>{window.blockQueue=true;window.queueSocket.close()})
    await card.getByText(/trying to reconnect/).waitFor()
    await card.getByText(/Last updated .*IST/).waitFor()
    await card.getByText(E.label,{exact:true}).waitFor()
    await shot(patient,'connection-lost')
    await api(E.token,'/patients/me/queue/'+later.id+'/travel',{minutes:45},200,'PUT')
    await status.filter({hasText:'Checking periodically'}).waitFor({timeout:30000})
    await scheduled(later).getByText('Travel time · 45 min').waitFor({timeout:25000})
    await shot(patient,'fallback')
    await patient.evaluate(()=>{window.blockQueue=false})
    await connected()
    assert.equal(await patient.evaluate(()=>window.queueSocket.count),1)
    assert.equal(await card.getByText(/temporarily unavailable/).count(),0)
    await shot(patient,'connection-recovery')
    console.log('PASS no premature countdown, lost connection, stale warning, REST-synced change, single recovered subscription')
    const admin=await signIn('owner')
    const settingsPanel=admin.locator('details').filter({has:admin.locator('input[name=arrivalBuffer]')})
    await settingsPanel.locator('summary').click()
    const buffer=settingsPanel.locator('input[name=arrivalBuffer]')
    assert.equal(await buffer.inputValue(),'15')
    await buffer.fill('18')
    const saved=admin.waitForResponse(r=>r.url().endsWith(settings) && r.request().method()==='PUT')
    await settingsPanel.getByRole('button',{name:'Save settings'}).click()
    assert.equal((await saved).status(),200)
    const changed=await view(E)
    assert.equal(Date.parse(changed.estimated+'Z')-Date.parse(changed.arriveBy+'Z'),18*60000)
    await card.getByText('Recommended arrival').locator('..').getByText(clock(changed.arriveBy.slice(11))).waitFor()
    await settingsPanel.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await shot(admin,'policy')
    await admin.close()
    await api(adminToken,settings,policy,200,'PUT')
    await card.getByText('Recommended arrival').locator('..').getByText(clock(plan.arriveBy.slice(11))).waitFor()
    console.log('PASS admin policy change recalculates arrival in the open patient tab')
    const doc=await signIn('doctor')
    const desk=await signIn('desk')
    const another=await signIn('E')
    await another.getByRole('region',{name:'Live queue'}).getByText(E.label,{exact:true}).waitFor()
    await Promise.all([arrive(A),readers(2)])
    const calls=await Promise.all([1,2].map(()=>api(deskToken,next,{},[200,400])))
    assert.equal(calls.filter(x=>x.id===A.id).length,1)
    await doc.getByRole('heading',{name:/Synthetic Checkup Patient/}).waitFor()
    const attending='Doctor is attending token '+A.label
    await card.getByText(attending,{exact:true}).waitFor()
    await another.getByRole('region',{name:'Live queue'}).getByText(attending,{exact:true}).waitFor()
    const first=await timer.innerText()
    await patient.waitForFunction(text=>document.querySelector('[role=timer]')?.innerText!==text,first)
    await another.close()
    console.log('PASS two independent patient sessions received the same call while reception and doctor were online')
    assert.equal((await view(E)).serving,A.label)
    assert.equal((await view(E)).ahead,3)
    assert.equal(notice(E,'Turn approaching'),1)
    await arrive(B)
    await arrive(D)
    await pause(true)
    await card.getByText(/Consultations are temporarily paused/).waitFor()
    assert.equal(await timer.count(),0)
    assert.equal((await view(E)).estimated,null)
    // Simulate a slower clinic in the isolated fixture, then let the regular
    // resume event recompute the estimates and publish them to the open tab.
    const duration=minutes=>{
      for(const day of schedule.week) day.hours.minutes=minutes
      sql(`update doctor_profile_details set schedule='${JSON.stringify(schedule)}' where doctor_id=${d}`)
    }
    duration(12)
    await pause(false)
    await card.getByText(/running behind schedule/).waitFor()
    await timer.waitFor()
    const slower=await view(E)
    assert.ok(slower.waitMin>plan.waitMin)
    assert.notEqual(slower.arriveBy,plan.arriveBy)
    assert.notEqual(slower.leaveBy,plan.leaveBy)
    assert.ok((await timer.innerText())>first)
    await card.screenshot({path:'docs/day-28.2/doctor-delay.png'})
    await card.getByText('Estimated consultation').locator('..').getByText(clock(slower.estimated.slice(11))).waitFor()
    assert.equal(notice(E,'changed significantly'),1)
    assert.equal(notice(E,'Recommended departure'),1)
    assert.equal(notice(E,'Queue paused'),1)
    assert.equal(notice(E,'Queue resumed'),1)
    assert.equal(notice(E,'Turn approaching'),1)
    for(const width of [1366,820,390]) {
      await patient.setViewportSize({width,height:960})
      await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      const box=await card.boundingBox()
      assert.ok(box.y>=0 && box.y+box.height<=960,'queue card clipped at '+width)
      await shot(patient,'tracking-'+width)
      await planned.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      const futureBox=await planned.boundingBox()
      assert.ok(futureBox.y>=0 && futureBox.y+futureBox.height<=960,'future card clipped at '+width)
      await shot(patient,'scheduled-'+width)
    }
    duration(5)
    console.log('PASS automatic doctor assignment, patient live sync, refresh, reconnect, pause/resume, approaching and deduplication')
    const finish=async p=>{
      const clinical='/consultations/'+p.id
      await doc.getByRole('heading',{name:p===A?/Synthetic Checkup Patient/:new RegExp('Synthetic Patient '+p.role)}).waitFor()
      const rev=await api(doctor,clinical+'/draft?revision=0',{complaint:'Synthetic',diagnosis:'Synthetic',treatment:'QA',followUpRequired:false},200,'PUT')
      await api(doctor,clinical+'/complete?revision='+rev,{},200,'POST','clinical-completion')
      if(p===A) await api(doctor,clinical+'/complete?revision='+rev,{},400)
      await desk.locator('[data-visit="'+p.id+'"]').getByText('Confirm departure').waitFor()
      await api(deskToken,'/reception/'+p.id+'/depart',{})
      await doc.getByRole('heading',{name:'Waiting for Next Patient'}).waitFor()
    }
    const call=async p=>assert.equal((await api(deskToken,next,{})).id,p.id)
    await Promise.all([finish(A),readers(4)])
    await call(B)
    assert.equal((await view(E)).serving,B.label)
    await finish(B)
    // Advance C's synthetic slot without waiting for the real clinic clock.
    sql(`update appointments set slot_time='00:01' where id=${C.id}`)
    await skip(true)
    assert.equal((await view(C)).state,'SKIPPED')
    assert.equal(notice(C,'Temporarily skipped'),1)
    await skip(true,400)
    await skip(false)
    assert.equal((await view(C)).state,'VIRTUAL_WAITING')
    await skip(true)
    await call(D)
    assert.equal((await view(E)).ahead,0)
    await desk.getByText('Temporarily skipped',{exact:false}).first().waitFor()
    await shot(desk,'reception')
    await arrive(C)
    await arrive(E)
    await card.getByText(/Your arrival has been confirmed/).waitFor()
    assert.equal((await updates(E)).notices.filter(n=>n.appointmentId===E.id && n.notificationType==='QUEUE_CHECKED_IN').length,1)
    assert.equal((await view(C)).ahead,1)
    const priority='/appointments/'+C.id+'/priority'
    await api(E.token,priority,{emergencyPriority:true,priorityLevel:1},403,'PATCH')
    await api(doctor,priority,{emergencyPriority:true,priorityLevel:1},200,'PATCH')
    assert.equal((await view(C)).ahead,0)
    assert.equal((await view(E)).ahead,1)
    await card.getByText('Patients waiting before you: 1',{exact:true}).waitFor()
    await api(doctor,priority,{emergencyPriority:false,priorityLevel:3},200,'PATCH')
    assert.equal((await view(C)).ahead,1)
    console.log('PASS authorized priority reorders the queue and the open patient estimate, patient priority change denied')
    const ticket=await api(deskToken,'/reception/walk-in',{
      doctorId:d,slot:slots[5],phone:phone(),type:'REGULAR_OPD',verified:true,
      patient:{name:'Synthetic Patient Walkin',gender:'OTHER',dob:'1991-05-16'},
    })
    const walk={role:'Walkin',id:ticket.id,label:ticket.token}
    assert.equal(ticket.status,'WAITING')
    assert.equal(new Set([...people,walk].map(p=>p.label)).size,6)
    assert.equal((await view(C)).ahead,1)
    assert.equal(sql('select p.user_id is null from appointments a join patients p on a.patient_id=p.id where a.id='+walk.id),'t')
    await finish(D)
    await call(E)
    await card.getByText(/Your turn has arrived/).waitFor()
    assert.equal(await timer.count(),0)
    assert.equal((await updates(E)).notices.filter(n=>n.appointmentId===E.id && n.notificationType==='QUEUE_CALLED').length,1)
    await finish(E)
    assert.equal((await updates(E)).notices.filter(n=>n.appointmentId===E.id && n.notificationType==='VISIT_COMPLETED').length,1)
    console.log('PASS live check-in and call, stopped countdown and unique check-in, call and completion alerts')
    await call(C)
    await finish(C)
    await call(walk)
    await finish(walk)
    await api(deskToken,next,{},400)
    for(const p of [...people,walk]) {
      assert.equal(sql('select count(*) from consultation_sessions where record_id is not null and appointment_id='+p.id),'1')
      assert.equal(sql('select count(distinct token) from queue_history where appointment_id='+p.id),'1')
      assert.equal(sql("select count(*) from queue_history where queue_status='CALLED' and appointment_id="+p.id),'1')
    }
    console.log('PASS A → B → D → E → C → Walkin, skip/restore, late reinsertion, six unique tokens, six completed sessions')
    const absent=await book(B,slots[6])
    const endpoint='/reception/'+absent.id+'/no-show'
    await api(deskToken,endpoint,{reason:'Too early'},400)
    sql(`update appointments set slot_time='00:02' where id=${absent.id}`)
    await pause(true)
    await pause(false)
    assert.ok(notice(absent,'Doctor running late'))
    assert.ok(notice(absent,'Recommended hospital arrival'))
    await api(deskToken,endpoint,{reason:'Desk review'},200)
    assert.equal(notice(absent,'no-show'),1)
    assert.equal(sql("select count(*) from queue_history where actor_id is not null and reason='Desk review' and queue_status='NO_SHOW' and appointment_id="+absent.id),'1')
    const emergency='/doctors/me/emergency-leave'
    const body={date:future,reason:'Synthetic leave'}
    const expected=await api(doctor,emergency+'/preview',body)
    const leaves=await api(doctor,emergency,{...body,expected})
    await api(B.token,'/appointments',{...contested(B),appointmentDate:future},400)
    await scheduled(tomorrow).waitFor({state:'hidden'})
    assert.equal(notice(extra[1],'emergency leave'),1)
    await api(doctor,emergency+'/'+leaves[0].id+'/withdraw',{})
    assert.equal((await updates(E)).upcoming.find(a=>a.id===extra[1].id).queueToken,extra[1].queueToken)
    const partial={date:future,start:'10:00',end:'12:00',reason:'QA partial closure'}
    const closures=await api(doctor,emergency,{...partial,expected:await api(doctor,emergency+'/preview',partial)})
    await api(B.token,'/appointments',{...contested(B),appointmentDate:future},400)
    await planned.getByText(tomorrow.queueToken,{exact:true}).waitFor()
    await api(doctor,emergency+'/'+closures[0].id+'/withdraw',{})
    console.log('PASS booking blocked during full and partial leave, unaffected future visit preserved')
    assert.equal(sql('select count(*) from payments where appointment_id in (select id from appointments where doctor_id='+d+')'),'0')
    console.log('PASS time thresholds, delay, arrival, no-show cutoff and staff audit, emergency leave and withdrawal')

    // Only the disposable fixture changes dates. Fast-forward the response clock,
    // leaving all tokens, estimates and positions supplied by the real QA backend.
    const overnight=await secondBooking(future)
    await api(E.token,'/patients/me/queue/'+overnight.id+'/travel',{minutes:12},200,'PUT')
    await expand(overnight)
    await scheduled(overnight).getByText('Travel time · 12 min').waitFor()
    let ticked=false
    await patient.route('**/patients/me/emergency-updates*',async route=>{
      const response=await route.fetch()
      const json=await response.json()
      if(!ticked) json.serverTime=new Date(Date.parse(json.nextClinicDay)-3000).toISOString()
      await route.fulfill({response,json})
    })
    await patient.reload()
    await visit(overnight).getByText('Token · '+overnight.queueToken,{exact:true}).waitFor()
    await patient.waitForFunction(()=>window.queueSocket?.count===1)
    sql(`update appointments set appointment_date='${today}' where id=${overnight.id}`)
    ticked=true
    const transitioned=patient.locator('#visit-'+overnight.id).getByRole('region',{name:'Live queue'})
    await transitioned.getByText('Check in at reception',{exact:true}).waitFor({timeout:9000})
    await transitioned.getByText(overnight.queueToken,{exact:true}).waitFor()
    await transitioned.getByText('Travel time · 12 min').waitFor()
    await expand(later)
    await scheduled(later).getByText('Appointment confirmed',{exact:true}).waitFor()
    assert.equal(sql('select count(distinct token) from queue_history where appointment_id='+overnight.id),'1')
    console.log('PASS simulated clinic midnight automatically switches the same token to live while later visits stay scheduled')
    await patient.setViewportSize({width:1366,height:960})
    patient.once('dialog',dialog=>dialog.accept())
    await patient.locator('#visit-'+later.id).getByRole('button',{name:'Cancel',exact:true}).click()
    await scheduled(later).waitFor({state:'hidden'})
    assert.equal(sql('select status from appointments where id='+later.id),'CANCELLED')
    assert.equal(notice(later,'Appointment cancelled'),1)
    console.log('PASS confirmed cancellation removes tracking and emits one notice')
    await patient.getByRole('button',{name:'Profile',exact:true}).click()
    await patient.getByRole('button',{name:'Sign Out',exact:true}).click()
    await patient.waitForFunction(()=>!window.queueSocket || window.queueSocket.readyState===3)
    await transitioned.waitFor({state:'hidden'})
    console.log('PASS logout clears patient tracking and closes socket')
    for(const [name,items] of samples){
      const times=items.map(v=>v.ms).sort((a,b)=>a-b)
      const n=times.length
      const codes={}
      for(const {status} of items) codes[status]=(codes[status]||0)+1
      const row={name,n,avg:times.reduce((a,b)=>a+b,0)/n,p95:times[Math.ceil(.95*n)-1],max:times[n-1],
        atLeast300:times.filter(x=>x>=300).length,codes}
      console.log('METRIC '+JSON.stringify(row,(k,v)=>typeof v==='number'?Number(v.toFixed(2)):v))
    }
  }
  const { preview } = await import('vite')
  const server = await preview({
    root: require('node:path').resolve(__dirname, '..'),
    configFile: false,
    preview: {
      port: 5173,
      strictPort: true,
      host: '127.0.0.1',
      proxy: { '/api': { target: `http://127.0.0.1:${port}`, ws: true, changeOrigin: true } },
    },
  })
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const folder = 'docs/day-28.2/'
  fs.mkdirSync(folder, { recursive: true })
  const shot = async (page, name) => {
    await page.evaluate(() => document.fonts.ready)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow ${name}`)
    await page.screenshot({
      path: `${folder}${name}.png`,
      fullPage: name==='reception',
      animations: 'disabled',
      style: 'header.sticky{position:static!important}',
    })
  }

  try { await browserTasks(browser,shot)
  } finally {
    await browser.close()
    await server.close()
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
