// Requires an isolated, schema-only QA database with pgcrypto, mock mail and the local profile.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {randomBytes,randomInt}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const port=Number(process.env.QA_BACKEND_PORT||18127)
const db=process.env.RECEPTION_QA_DB
assert.match(db||'',/^madeasi_reception_qa_[0-9]+$/)
const sql=input=>execFileSync('C:/Program Files/PostgreSQL/17/bin/psql.exe',
  ['-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U','postgres','-d',db],
  {input,encoding:'utf8',env:{...process.env,PGPASSWORD:process.env.DB_PASSWORD}}).trim()
const key=randomBytes(7).toString('hex')
const password=randomBytes(24).toString('hex')
const phone=()=>String(randomInt(7000000000,9999999999))
const contact=phone()
const email=role=>role+key+'@example.test'
const user=(name,role,number=phone())=>Number(sql(`insert into users(email,phone,role,is_verified,email_verified_at,password_hash)
  values('${email(name)}','${number}','${role}',true,now(),crypt('${password}',gen_salt('bf',10))) returning id`))
const hospital=name=>Number(sql(`insert into hospitals(admin_user_id,registration_number,name,hospital_type,phone,address_line,city,state,pincode,
  is_verified,application_status,status_at,submitted_at) values(${user(name,'HOSPITAL_ADMIN')},'${name+key}','Synthetic Clinic ${name+key}','CLINIC','${phone()}',
  'Synthetic street','Noida','UP','123456',true,'APPROVED',now(),now()) returning id`))

async function api(token,path,body,status=200,method=body?'POST':'GET') {
  const response=await fetch('http://127.0.0.1:'+port+'/api/v1'+path,{method,
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body?JSON.stringify(body):undefined})
  if(response.headers.get('content-type')?.includes('application/pdf')){
    assert.equal(response.status,status)
    assert.match(response.headers.get('cache-control'),/no-store/)
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,5).toString(),'%PDF-')
    return
  }
  const text=await response.text()
  if(![status].flat().includes(response.status)) throw Error(path+' HTTP '+response.status+' '+(response.ok?'unexpected success':JSON.parse(text||'{}').message))
  return text?JSON.parse(text):null
}
async function login(name,pass=password,newPassword,status=200) {
  const result=await api(null,'/auth/login',{identifier:email(name),password:pass,newPassword},status)
  return result.accessToken
}
async function subscribe(token) {
  const socket=new WebSocket('ws://127.0.0.1:'+port+'/api/live',{headers:{Origin:'http://localhost:5173'}})
  let events=0,unexpected=false
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('STOMP timeout')),12000)
    socket.onopen=()=>socket.send('CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer '+token+'\n\n\0')
    socket.onerror=()=>reject(Error('WebSocket failed'))
    socket.onmessage=({data})=>{
      if(data.startsWith('CONNECTED')) {
        socket.send('SUBSCRIBE\nid:reception\ndestination:/user/queue/dashboard\n\n\0')
        clearTimeout(timer)
        resolve()
      } else if(data.startsWith('MESSAGE')){
        if(data.split('\n\n')[1]?.replace(/\0/g,'').trim()!=='sync')unexpected=true
        events++
      }
    }
  })
  await delay(300)
  return {socket,count:()=>events,unexpected:()=>unexpected}
}

async function finish(doctor,id,race=false) {
  const clinical='/consultations/'+id
  const rev=await api(doctor,clinical+'/draft?revision=0',{complaint:'Synthetic',diagnosis:'Synthetic '+id,treatment:'Synthetic',
    prescription:{medicines:[{name:'Synthetic only',strength:'Test strength',form:'Tablet',dose:'Test dose',frequency:'Test schedule',duration:3,unit:'days',
      instructions:'Synthetic instructions'}],diagnosis:'Synthetic '+id,instructions:'Synthetic QA'}},200,'PUT')
  const complete=()=>api(doctor,clinical+'/complete?revision='+rev,{},race?[200,400]:200)
  if(!race) return complete()
  assert.equal((await Promise.all([complete(),complete()])).filter(result=>result===null).length,1)
}
async function check() {
  const h=hospital('owner'), other=hospital('other')
  const du=user('doctor','DOCTOR'), pu=user('patient','PATIENT',contact)
  const pid=Number(sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender)
    values(${pu},'QA${key}','Test Owner','2000-01-01','OTHER') returning id`))
  const d=Number(sql(`insert into doctor_applications(user_id,full_name,status,authority,registration,registered_year)
    values(${du},'Test Doctor','APPROVED','Test','${key}',2010);
    insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification)
    values(${du},${h},'${key}','Test Doctor','General','OPD','Test') returning id`))
  const schedule={revision:1,types:['REGULAR_OPD'],dates:[],week:Array.from({length:7},(_,i)=>({
    day:i+1,hours:{start:'00:00',end:'23:59',minutes:5,breaks:[]}}))}
  sql(`insert into doctor_profile_details(doctor_id,schedule) values(${d},'${JSON.stringify(schedule)}')`)
  const admin=await login('owner'), outsider=await login('other'), patient=await login('patient'), doctor=await login('doctor')
  const base='/hospital-admin/'+h
  const accounts=base+'/receptionists'
  const make=(token,hospital,name)=>api(token,'/hospital-admin/'+hospital+'/receptionists',
    {fullName:'Synthetic staff',phone:phone(),email:email(name)},201)
  if(process.env.RECEPTION_BROWSER==='1') return browserCheck(doctor,h,d)
  const created=await make(admin,h,'desk')
  const opposite=await make(outsider,other,'second')
  const colleague=await make(admin,h,'colleague')
  const second=await login('colleague',colleague.temporaryPassword,password)
  const staff=created.receptionist
  const reset=accounts+'/'+staff.id+'/reset-access'
  await api(outsider,reset,{},403)
  await api(admin,accounts+'/'+opposite.receptionist.id+'/reset-access',{},404)
  await api(patient,accounts,undefined,403)
  await api(admin,'/reception',undefined,403)
  await api(admin,base+'/statistics')
  await login('desk',created.temporaryPassword,undefined,400)
  const first=await login('desk',created.temporaryPassword,password)
  const foreign=await login('second',opposite.temporaryPassword,password)
  const previous=await subscribe(first)
  const changed=await api(admin,reset,{sendEmailNotice:true})
  for(let i=0;i<30 && previous.socket.readyState!==WebSocket.CLOSED;i++) await delay(100)
  assert.equal(previous.socket.readyState,WebSocket.CLOSED,'Active socket closes on reset')
  assert.equal(changed.mailDispatched,false)
  await api(first,'/reception',undefined,[401,403])
  await login('desk',password,undefined,401)
  await login('desk',changed.temporaryPassword,undefined,400)
  await login('desk',changed.temporaryPassword,'password',400)
  const desk=await login('desk',changed.temporaryPassword,password)
  await login('desk',changed.temporaryPassword,undefined,401)
  assert.ok(sql('select password_hash from users where id='+staff.userId).startsWith('$2'))
  assert.ok(!sql('select details_json from audit_logs where target_table=\'hospital_receptionists\'').includes(changed.temporaryPassword))
  assert.ok(!(await api(admin,accounts))[0].temporaryPassword)
  console.log('PASS staff isolation, BCrypt, temporary change, mock reset, old JWT rejected')
  user('system','SYSTEM_ADMIN')
  user('unrelated','PATIENT')
  const system=await login('system'), unrelated=await login('unrelated')
  const [channel,watch,assigned,isolated]=await Promise.all([desk,patient,doctor,foreign].map(subscribe))
  const observe=async(who,op,label)=>{
    const before=who.count(), result=await op()
    for(let i=0;i<40 && before===who.count();i++)await delay(100)
    assert.ok(who.count()>before,'Missing sync for '+label)
    return result
  }
  const board=await api(desk,'/reception')
  await api(desk,'/consultations/mine',undefined,403)
  assert.equal(board.policy.lateArrivalGraceMins,null)
  assert.equal(board.policy.noShowCutoffMins,null)
  const times=(await api(desk,'/reception/doctors/'+d+'/slots')).times.slice(-14)
  assert.ok(times.length===14,'Need fourteen remaining five-minute slots today')
  const person={name:'Synthetic Relative',gender:'OTHER',dob:'2005-03-15'}
  const visit={hospitalId:h,doctorId:d,appointmentDate:board.date,slotTime:times[1],patientId:pid,tokenNumber:72}
  const book=()=>api(patient,'/appointments',visit,[201,400,409])
  const race=await Promise.all([book(),book()])
  assert.equal(race.filter(v=>v.id).length,1)
  const online=race.find(v=>v.id)
  assert.equal(online.tokenNumber,1)
  assert.equal(online.queueToken,'T-001')
  assert.equal(online.status,'CONFIRMED')
  const familyDetails={hospitalId:h,doctorId:d,date:board.date,type:'REGULAR_OPD'}
  const family=await api(patient,'/appointments/family',{...familyDetails,slot:times[0],patient:person,relationship:'Parent'})
  const [member]=await api(patient,'/appointments/family')
  assert.equal(member.relationship,'Parent')
  assert.equal(member.verified,false)
  const reuse={...familyDetails,slot:times[4],healthId:member.healthId,patientId:member.id}
  assert.deepEqual(await api(unrelated,'/appointments/family'),[])
  await api(unrelated,'/appointments/family',reuse,403)
  await api(patient,'/appointments/family',{...reuse,healthId:'Wrong'},403)
  await api(patient,'/appointments/family',{...familyDetails,slot:times[4],patient:person},400)
  await api(system,'/appointments/family',undefined,403)
  const leave='/doctors/me/emergency-leave'
  const period={date:board.date,reason:'Synthetic closure'}
  const expected=await api(doctor,leave+'/preview',period)
  assert.equal(expected.length,2)
  const leaves=await observe(watch,()=>api(doctor,leave,{...period,expected}),'emergency leave')
  await api(doctor,leave+'/'+leaves[0].id+'/withdraw',{})
  const booking={id:family.id,phone:contact}
  await api(foreign,'/reception/verify',booking,400)
  await api(foreign,'/reception/'+family.id+'/skip?skipped=true',{reason:'Out of scope'},400)
  await api(foreign,'/reception/doctors/'+d+'/next',{},400)
  await api(desk,'/reception/verify',{...booking,phone:'0000000000'},400)
  const match=await api(desk,'/reception/verify',booking)
  assert.equal(match.appointment_date,board.date)
  assert.equal(match.date_of_birth,person.dob)
  assert.ok(match.family && match.patient_id!==pid && match.full_name===person.name)
  const updates=()=>api(patient,'/patients/me/emergency-updates')
  assert.ok((await updates()).upcoming.some(a=>a.id===family.id))
  assert.equal((await updates()).positions.find(a=>a.appointment===family.id).state,'VIRTUAL_WAITING')
  for(const [visit,minutes] of [[online,15],[family,45]])
    await api(patient,'/patients/me/queue/'+visit.id+'/travel',{minutes},200,'PUT')
  const independent=await updates()
  assert.equal(independent.meta[family.id].patientId,member.id)
  assert.equal(independent.meta[online.id].patientId,pid)
  assert.equal(independent.positions.find(v=>v.appointment===family.id).travel,45)
  assert.equal(independent.positions.find(v=>v.appointment===online.id).travel,15)
  await api(unrelated,'/patients/me/queue/'+family.id+'/travel',{minutes:1},400,'PUT')
  console.log('PASS self and family identities, independent travel, unrelated travel update denied')
  assert.ok(!(await api(unrelated,'/patients/me/emergency-updates')).positions.some(a=>a.appointment===family.id))
  await api(desk,'/reception/'+family.id+'/skip?skipped=true',{reason:'Manual review'})
  assert.equal((await updates()).positions.find(a=>a.appointment===family.id).state,'SKIPPED')
  await api(desk,'/reception/'+family.id+'/skip?skipped=false',{reason:'Patient at desk'})
  await api(doctor,'/consultations/'+family.id+'/start',{},400)
  const arrival={booking,patientId:match.patient_id,verified:true}
  await api(desk,'/reception/check-in',{...arrival,patientId:pid},400)
  const arrive=token=>api(token,'/reception/check-in',arrival,[200,400])
  const checkIns=await observe(watch,()=>Promise.all([arrive(desk),arrive(second)]),'patient check-in')
  assert.equal(checkIns.filter(t=>t.token).length,1)
  console.log('PASS concurrent slot protection, online/family verification, duplicate arrival blocked')
  const walk={phone:phone(),doctorId:d,slot:times[2],patient:person,type:'REGULAR_OPD',verified:true}
  const [fresh,regular]=await Promise.all([api(desk,'/reception/walk-in',walk),
    api(second,'/reception/check-in',{booking:{id:online.id,phone:contact},verified:true,patientId:pid})])
  assert.equal(online.queueToken,regular.token)
  for(const visit of [online,family]) {
    await api(patient,'/appointments/'+visit.id+'/cancel',null,400,'PATCH')
    assert.equal((await updates()).positions.find(v=>v.appointment===visit.id).state,'WAITING')
  }
  console.log('PASS verified arrivals stay active after a late cancellation attempt for self or family')
  assert.ok(fresh.token!==regular.token)
  const search={phone:walk.phone,healthId:fresh.healthId}
  await api(foreign,'/reception/identify',search,400)
  const found=await api(desk,'/reception/identify',search)
  assert.equal(sql('select has_account from patients where id='+found.id),'f')
  const reviewRequest={name:person.name,dob:person.dob,phone:walk.phone}
  assert.deepEqual(await api(foreign,'/reception/matches',reviewRequest),[])
  assert.deepEqual((await api(desk,'/reception/matches',reviewRequest)).map(r=>r.id),[found.id])
  await api(desk,'/reception/walk-in',{...walk,slot:times[3]},400)
  await api(desk,'/reception/walk-in',{...walk,...search,slot:times[3],patient:undefined,patientId:pid},400)
  const returning=await api(desk,'/reception/walk-in',{...walk,...search,slot:times[3],patient:undefined,patientId:found.id})
  const verified=await api(desk,'/reception/identify',{phone:contact,healthId:'QA'+key})
  assert.equal(verified.id,pid)
  const nextPath='/reception/doctors/'+d+'/next'
  const next=()=>api(desk,nextPath,{},[200,400])
  await api(doctor,'/doctors/me/queue-paused?paused=true',{},200,'PUT')
  await api(desk,nextPath,{},400)
  await api(doctor,'/doctors/me/queue-paused?paused=false',{},200,'PUT')
  const ordered=(await api(desk,'/reception')).visits.filter(v=>v.status==='WAITING')
  assert.equal(new Set(ordered.map(v=>v.queue_token)).size,4)
  const calls=await observe(assigned,()=>Promise.all([next(),api(second,nextPath,{},[200,400])]),'assignment')
  assert.equal(calls.filter(t=>t.id===family.id).length,1)
  await api(desk,'/reception/'+family.id+'/depart',{},400)
  console.log('PASS new and existing walk-ins, hospital privacy, concurrent token allocation and Call Next')
  const clinical='/consultations/'+family.id
  await api(doctor,clinical+'/start',{})
  const proof={verified:true,healthId:member.healthId}
  const hand='/reception/'+family.id+'/prescription/1'
  const pdf=hand+'/pdf?output=PRINT'
  await api(desk,pdf,proof,403)
  await api(desk,clinical+'/draft?revision=0',{},403,'PUT')
  await observe(channel,()=>finish(doctor,family.id,true),'completion')
  const version=sql('select id from prescription_versions where appointment_id='+family.id)
  for(const actor of [system,admin,desk,patient,unrelated])
    await api(actor,'/consultations/prescriptions/'+version+'/pdf',undefined,403)
  for(const actor of [system,admin,patient,doctor])await api(actor,pdf,proof,403)
  await api(null,pdf,proof,[401,403])
  await api(foreign,pdf,proof,400)
  await api(desk,pdf,{...proof,healthId:fresh.healthId},403)
  await api(desk,hand+'/handoff',proof,400)
  await api(desk,pdf,proof)
  await api(desk,hand+'/pdf?output=DOWNLOAD',proof)
  await api(second,hand+'/handoff',proof,400)
  await api(desk,hand+'/handoff',proof)
  await api(desk,pdf,proof,403)
  assert.equal(sql("select count(*) from audit_logs where action='EXPORT' and target_table='prescription_versions' and target_record_id="+version+" and actor_user_id="+staff.userId),'2')
  assert.equal(sql('select count(*) from prescription_handoffs where version_id='+version),'1')
  assert.equal(sql("select count(*) from notifications where notification_type='CONSULTATION_COMPLETED' and user_id="+staff.userId),'1')
  assert.equal(sql('select count(*) from prescription_versions where appointment_id='+family.id),'1')
  await api(desk,nextPath,{},400)
  await api(foreign,'/reception/'+family.id+'/depart',{},400)
  const depart=id=>api(desk,'/reception/'+id+'/depart',{})
  await observe(watch,()=>depart(family.id),'departure')
  await api(desk,pdf,proof,403)
  assert.equal(sql('select count(*) from health_records where patient_id='+pid),'0')
  console.log('PASS consultation, STOMP reception notification, departure and family chart separation')
  assert.equal((await api(patient,'/appointments/family'))[0].verified,true)
  const again=await api(patient,'/appointments/family',reuse)
  await api(desk,'/reception/check-in',{...arrival,booking:{...booking,id:again.id}})
  assert.equal((await api(patient,'/appointments/family')).length,1)
  for(const {id} of [...ordered.slice(1),again]){
    assert.equal((await observe(assigned,next,'advance')).id,id)
    const path='/consultations/'+id
    await api(doctor,path+'/start',{})
    if(id===again.id || id===returning.id){
      const consent='/reception/'+id+'/consent?grant='
      const verify=id===again.id?proof:{verified:true,healthId:fresh.healthId}
      await api(doctor,path+'/history',undefined,403)
      await api(foreign,consent+'true',verify,400)
      await api(desk,consent+'true',verify)
      const records=await api(doctor,path+'/history')
      const prior=id===again.id?family.id:fresh.id
      assert.deepEqual(records.map(r=>r.appointment_id),[prior])
      assert.equal(records[0].diagnosis,'Synthetic '+prior)
      assert.equal(records[0].prescriptions[0].status,'ISSUED')
      await api(desk,consent+'false',verify)
      await api(doctor,path+'/history',undefined,403)
    }
    await finish(doctor,id)
    if(id===online.id)await api(desk,'/reception/'+id+'/prescription/1/pdf?output=PRINT',{verified:true,healthId:'QA'+key},403)
    if(id===fresh.id)await api(desk,'/reception/'+id+'/prescription/1/pdf?output=PRINT',{verified:true,healthId:fresh.healthId})
    await depart(id)
  }
  const chart=await api(patient,'/consultations/mine')
  assert.deepEqual(chart.records.map(r=>r.appointment_id),[online.id])
  const otherMember=await api(patient,'/appointments/family',{...familyDetails,slot:times[8],patient:{...person,name:'Other Relative'}})
  assert.ok(otherMember.id && (await api(patient,'/appointments/family')).length===2)
  const extra=await api(patient,'/appointments',{...visit,slotTime:times[9]},201)
  const change='/appointments/'+extra.id
  await observe(watch,()=>api(patient,change+'/reschedule',{appointmentDate:board.date,slotTime:times[10]},200,'PATCH'),'reschedule')
  await observe(watch,()=>api(patient,change+'/cancel',null,200,'PATCH'),'cancel')
  console.log('PASS family reuse, duplicate review, consent, PDF restrictions and audit, mixed queue, reschedule and cancellation')
  const past=slot=>Number(sql(`insert into appointments(hospital_id,doctor_id,patient_id,appointment_date,slot_time,status)
    values(${h},${d},${pid},'${board.date}','${slot}','CONFIRMED') returning id`))
  const late=past('00:01'), missed=past('00:02'), review=past('00:03')
  const lateBody={booking:{id:late,phone:contact},verified:true,patientId:pid}
  await api(desk,'/reception/check-in',lateBody,400)
  await api(desk,'/reception/check-in',{...lateBody,review:'Doctor available'})
  const absent=id=>'/reception/'+id+'/no-show'
  await api(desk,absent(review),{},400)
  await api(desk,absent(review),{reason:'Confirmed absent'})
  await api(admin,base+'/policy',{lateArrivalGraceMins:2,noShowCutoffMins:5,allowLateCheckIn:false,releaseNoShowSlot:false},200,'PUT')
  await api(desk,'/reception/check-in',{...lateBody,booking:{id:missed,phone:contact},review:'Checked'},400)
  const recent=past(sql("select to_char((now() at time zone 'Asia/Kolkata')-interval '1 minute','HH24:MI:SS')"))
  await api(desk,'/reception/check-in',{...lateBody,booking:{id:recent,phone:contact}})
  const future=past(times[6])
  await api(desk,absent(future),{reason:'Too early'},400)
  await api(desk,absent(missed),{reason:'Confirmed absent'})
  assert.equal(sql('select hold_no_show_slot from appointments where id='+missed),'t')
  await api(admin,accounts+'/'+staff.id+'/status',{active:false},200,'PATCH')
  await api(desk,'/reception',undefined,[401,403])
  await api(admin,accounts+'/'+staff.id+'/status',{active:true},200,'PATCH')
  const expiring=await api(admin,reset,{})
  sql('update hospital_receptionists set temporary_expires_at=now() where id='+staff.id)
  await login('desk',expiring.temporaryPassword,password,400)
  assert.equal(isolated.count(),0,'Other hospital received events')
  for(const stream of [watch,assigned,isolated,channel]){
    assert.equal(stream.unexpected(),false,'Only invalidation frames are permitted')
    stream.socket.close()
  }
  console.log('PASS manual and configured late/no-show policy, suspension, reactivation and expiry')
}
async function browserCheck(doctor,h,d) {
  const {chromium}=require('playwright')
  const {preview}=await import('vite')
  const server=await preview({root:require('node:path').resolve(__dirname,'..'),configFile:false,preview:{
    port:5173,strictPort:true,host:'127.0.0.1',proxy:{'/api':{target:'http://127.0.0.1:'+port,ws:true,changeOrigin:true}}}})
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    const page=await browser.newPage({viewport:{width:1280,height:920}})
    page.setDefaultTimeout(15000)
    page.on('pageerror',err=>console.error(err.name,err.message.slice(0,100)))
    page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)})
    async function signIn(p,role,secret) {
      await p.goto('http://127.0.0.1:5173/login')
      await p.locator('#login-identifier').fill(email(role))
      await p.locator('#login-password').fill(secret)
      await p.locator('button[type=submit]').click()
    }
    await signIn(page,'owner',password)
    await page.locator('summary').filter({hasText:'Receptionists ('}).click()
    const form=page.locator('form').filter({hasText:'Create & activate'})
    await form.locator('[name=fullName]').fill('Synthetic Reception')
    await form.locator('[name=email]').fill(email('front'))
    await form.locator('[name=phone]').fill(phone())
    await form.locator('button').click()
    const code=page.locator('[role=alert] code')
    await code.waitFor()
    await page.getByText('Dismiss password').click()
    assert.equal(await code.count(),0)
    page.on('dialog',dialog=>dialog.accept())
    await page.getByRole('button',{name:'Reset password',exact:true}).click()
    const temp=await code.textContent()
    await page.getByText('Dismiss password').click()
    const front=await browser.newPage({viewport:{width:390,height:844}})
    front.setDefaultTimeout(15000)
    front.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)})
    // Observe the real browser socket without recording CONNECT headers or credentials.
    await front.addInitScript(()=>{
      const Native=window.WebSocket
      window.WebSocket=class extends Native {
        constructor(...args){
          super(...args)
          window.deskStream=this
          this.subscriptions=0
        }
        send(frame){
          if(typeof frame==='string' && frame.startsWith('SUBSCRIBE') && frame.includes('/user/queue/dashboard'))this.subscriptions++
          super.send(frame)
        }
      }
    })
    await signIn(front,'front',temp)
    await front.locator('input[autocomplete=new-password]').fill(password)
    await front.locator('button[type=submit]').click()
    await front.getByText('Today’s queue').waitFor()
    await front.waitForFunction(()=>window.deskStream?.subscriptions===1)
    await front.evaluate(()=>{performance.clearResourceTimings();window.initialStream=window.deskStream;window.deskStream.close()})
    await front.waitForFunction(()=>window.deskStream!==window.initialStream && window.deskStream?.subscriptions===1)
    await front.waitForFunction(()=>performance.getEntriesByType('resource').filter(r=>r.name.endsWith('/v1/reception')).length>=1)
    assert.equal(await front.evaluate(()=>window.deskStream.subscriptions),1)
    console.log('PASS Chrome socket recovery and dashboard subscription')
    await front.getByRole('button',{name:'Walk-in'}).click()
    await front.getByLabel('Patient record').selectOption('new')
    await front.locator('[name=patientName]').fill('Synthetic Mobile')
    await front.locator('[name=gender]').selectOption('OTHER')
    await front.locator('[name=dob]').fill('1999-01-01')
    const mobile=phone()
    await front.locator('[name=phone]').fill(mobile)
    await front.locator('select').filter({hasText:'Choose a doctor'}).selectOption({index:1})
    await front.locator('input[type=checkbox]').check()
    await front.getByRole('button',{name:'Register and issue token'}).click()
    await front.getByText('Health ID MQ-',{exact:false}).waitFor()
    assert.ok(await front.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const folder='docs/day-24/reception/'
    require('node:fs').mkdirSync(folder,{recursive:true})
    const shot=async(p,name,target)=>{
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow')
      const options={path:folder+name+'.png',animations:'disabled',style:'header.sticky{position:static!important}'}
      if(target)await target.screenshot(options)
      else await p.screenshot({...options,fullPage:true})
    }
    const first=front.locator('[data-visit]').first()
    await first.waitFor()
    const id=Number(await first.getAttribute('data-visit'))
    const health=(await front.getByText('Health ID MQ-',{exact:false}).textContent()).match(/MQ-[a-f0-9]{20}/)[0]
    await shot(front,'mobile-token')
    await front.getByRole('button',{name:'Call next'}).click()
    await front.getByText(/CALLED · WALK IN/).waitFor()
    await api(doctor,'/consultations/'+id+'/start',{})
    await front.getByText('Record history permission').waitFor()
    await finish(doctor,id)
    await front.getByText(/Prescription handoff/).click()
    await first.getByLabel('Patient’s Health ID').fill(health)
    await first.getByRole('checkbox').check()
    const download=front.waitForEvent('download')
    await first.getByText('Download prescription PDF').click()
    assert.equal(await (await download).failure(),null)
    const print=front.waitForResponse(r=>r.url().endsWith('output=PRINT')&&r.status()===200)
    await first.getByText('Print prescription').click()
    await print
    await shot(front,'mobile-handoff')
    await first.getByText('Confirm prescription handed to patient').click()
    await first.getByText('Prescription handed over').waitFor()
    await first.getByText('Confirm departure').click()
    await first.getByText(/VISIT COMPLETED/).waitFor()
    console.log('PASS Chrome admin reset, one-time display, forced change, mobile walk-in, assignment, completion, PDF, print and departure')
    await front.setViewportSize({width:820,height:1024})
    await front.getByLabel('Patient record').selectOption('new')
    await front.locator('[name=patientName]').fill('Synthetic Mobile')
    await front.locator('[name=gender]').selectOption('OTHER')
    await front.locator('[name=dob]').fill('1999-01-01')
    await front.locator('[name=phone]').fill(mobile)
    await front.locator('select').filter({hasText:'Choose a doctor'}).selectOption({index:1})
    await front.locator('input[type=checkbox]').check()
    await front.getByText('Register and issue token').click()
    await front.getByText(/Use Synthetic Mobile/).waitFor()
    await shot(front,'tablet-review')
    await front.getByText(/Use Synthetic Mobile/).click()
    await front.getByText('Change patient').waitFor()
    await front.locator('input[type=checkbox]').check()
    await front.getByText('Register and issue token').click()
    await front.getByText(/WAITING · WALK IN/).waitFor()
    assert.equal(sql('select count(distinct patient_id) from appointments where hospital_id='+h),'1')
    console.log('PASS tablet possible duplicate, verified choice and walk-in reuse')
    const family=await browser.newPage({viewport:{width:390,height:844}})
    family.setDefaultTimeout(15000)
    await signIn(family,'patient',password)
    await family.waitForURL('**/dashboard/patient')
    async function bookFamily(existing){
      await family.goto('http://127.0.0.1:5173/search/hospitals/'+h+'/doctors/'+d)
      await family.getByRole('button',{name:'Book Appointment'}).click()
      await family.locator('fieldset button[aria-pressed]').last().click()
      await family.getByLabel('Booking for').selectOption('family')
      if(existing){
        await family.locator('[name=member]').selectOption({index:1})
        await family.getByLabel(/I confirmed the patient/).check()
      }else{
        await family.locator('[name=patientName]').fill('Synthetic Parent')
        await family.locator('[name=dob]').fill('1970-01-01')
        await family.locator('[name=gender]').selectOption('OTHER')
        await family.locator('[name=relationship]').fill('Parent')
      }
      await shot(family,existing?'family-reuse':'family-new',family.getByRole('group',{name:/Available times/}))
      const result=family.waitForResponse(r=>r.url().endsWith('/appointments/family')&&r.request().method()==='POST')
      await family.getByText('Confirm Appointment').click()
      const response=await result
      assert.equal(response.status(),200)
      await family.waitForURL('**/dashboard/patient')
      return (await response.json()).id
    }
    const booked=await bookFamily(false)
    await front.setViewportSize({width:1280,height:920})
    await front.getByRole('button',{name:'Online'}).click()
    await front.getByLabel('Appointment ID').fill(String(booked))
    await front.locator('[name=phone]').fill(contact)
    await front.getByText('Find appointment').click()
    await front.getByText(/Family booking/).waitFor()
    await front.getByLabel(/I verified the actual patient/).check()
    assert.equal(await front.getByText('Health ID MQ-',{exact:false}).count(),0)
    await shot(front,'desktop-family')
    await front.getByText('Confirm arrival and activate token').click()
    await front.locator('[data-visit="'+booked+'"]').getByText(/WAITING/).waitFor()
    const repeat=await bookFamily(true)
    assert.equal(sql('select count(distinct patient_id) from appointments where id in ('+booked+','+repeat+')'),'1')
    console.log('PASS desktop online verification and mobile family booking and reuse')
  } finally {
    await browser.close()
    await server.close()
  }
}
check().catch(e=>{console.error(e.message,e.stack.match(/reception\.cjs:\d+/g));process.exit(1)})
