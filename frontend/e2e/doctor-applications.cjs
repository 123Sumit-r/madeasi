// Run only against the original app in StartMock mode. Uses disposable synthetic identities.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {randomBytes,createHash}=require('node:crypto')
const {chromium}=require('playwright')
const bcrypt=require('bcryptjs')
const fs=require('node:fs')
const {setTimeout:delay}=require('node:timers/promises')
const doctorPath='/doctor-applications'
const origin='http://localhost:5173', base=origin+'/api/v1'
const route='/hospital-applications'
const run='day20'+randomBytes(5).toString('hex')
const password=randomBytes(22).toString('hex')+'Aa!'
const mail=n=>run+n+'@example.test'
const mobile=n=>'8'+n+String(parseInt(run.slice(-6),16)).padStart(8,'0')
const sql=input=>execFileSync('C:/Program Files/PostgreSQL/17/bin/psql.exe',
  ['-X','-w','-h','127.0.0.1','-U','postgres','-d','mediqueue_db','-Atq','-v','ON_ERROR_STOP=1'],
  {input,encoding:'utf8',stdio:'pipe',env:{...process.env,PGPASSWORD:process.env.DB_PASSWORD}}).trim()
const pictures='docs/day-20/'
const account=n=>({mobile:mobile(n),adminEmail:mail(n),password,confirmation:password})
const info={name:'Willowbrook Medical Centre',hospitalType:'PRIVATE',registration:'MH-20-'+run.slice(5),
  established:'2012',description:'Synthetic outpatient centre for local review.',departments:'General Medicine, Cardiology',
  opens:'09:00',closes:'18:00',emergency:false,state:'Uttar Pradesh',city:'Noida',locality:'Willow Lane',
  address:'14 Willow Lane',pin:'201301',latitude:null,longitude:null,email:'office@example.test',
  phone:mobile(8),website:'',representative:'Aarav Kapoor'}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const kinds=['certificate','licence','authorization']
const form=(data,n,bad=false)=>{
  const form=new FormData()
  const json=value=>new Blob([JSON.stringify(value)],{type:'application/json'})
  form.set('details',json(data))
  if(n)form.set('account',json({...account(n),role:'SYSTEM_ADMIN'}))
  for(const k of kinds)form.set(k,new Blob([bad?'not an image':png],{type:'image/png'}),'synthetic.png')
  return form
}
async function api(path,token,status=200,body,method=body?'POST':'GET') {
  const multipart=body instanceof FormData
  const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),
    ...(multipart?{}:{'Content-Type':'application/json'})},body:multipart?body:JSON.stringify(body)})
  if(res.status!==status)throw Error(method+' '+path+' got '+res.status+' expected '+status)
  if(res.headers.get('content-type')?.includes('application/json'))return res.json()
  return res
}
async function login(n) {return api('/auth/login',null,200,{identifier:mail(n),password})}
async function verify(n,role='HOSPITAL_ADMIN') {
  const {accessToken:t,user}=await login(n)
  assert.equal(user.role,role)
  assert.equal((await api('/auth/verification-status',t)).emailVerificationRequired,true)
  await api((role==='DOCTOR'?doctorPath:route)+'/mine',t,403)
  // Mock mail discards the link. Substitute a one-time test value on this fixture only.
  const token=randomBytes(32).toString('base64url')
  const hash=createHash('sha256').update(token).digest('hex')
  for(let i=0;i<20;i++){
    if(sql("update email_verification_tokens set token_hash='"+hash+"' where user_id="+user.id+
      " and used_at is null and not revoked returning id"))break
    await delay(100)
  }
  await api('/auth/verify-email',t,204,{token})
  await api('/auth/verify-email',t,400,{token})
  return t
}
const ids="select id from users where email in ("+[1,2,3,4,5,6,7].map(n=>"'"+mail(n)+"'").join(',')+")"
const hospitals="select id from hospitals where admin_user_id in ("+ids+")"
function cleanup(){
  sql("begin; delete from doctor_invitations where hospital_id in ("+hospitals+");"+
    "delete from notifications where notification_type='DOCTOR_APPLICATION' and message_body in (select 'Doctor application #'||id||' is ready for review.' from users where id in ("+ids+"));"+
    "delete from doctor_history where user_id in ("+ids+");delete from doctor_emergency_leave where doctor_id in (select id from doctors where user_id in ("+ids+"));"+
    "delete from audit_logs where actor_user_id in ("+ids+");"+
    "delete from appointments where hospital_id in ("+hospitals+") and patient_id in (select id from patients where user_id in ("+ids+"));"+
    "delete from doctors where user_id in ("+ids+");delete from patients where user_id in ("+ids+");"+
    "delete from hospital_status_history where hospital_id in ("+hospitals+");delete from hospitals where id in ("+hospitals+");"+
    "delete from account_events where user_id in ("+ids+");delete from users where id in ("+ids+");commit;")
}
let browser, stage
async function main(){
  assert.equal(process.env.DAY20_PROVIDER,'mock')
  fs.mkdirSync(pictures,{recursive:true})
  stage='launch'
  browser=await chromium.launch({channel:'chrome',headless:true})
  const p=await browser.newPage({viewport:{width:1366,height:1130}})
  p.setDefaultTimeout(9000)
  p.on('dialog',d=>d.accept())
  p.on('pageerror',e=>console.log('React error',e.name))
  p.on('response',r=>{if(r.status()>=400)console.log('Browser HTTP',r.status(),new URL(r.url()).pathname)})
  const button=name=>p.getByRole('button',{name,exact:true}).click()
  const shot=async(name,locator=p)=>{
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+name)
    if(name.endsWith('-mobile'))await p.screenshot({fullPage:true,path:pictures+name+'.png'})
    else await locator.screenshot({path:pictures+name+'.png'})
  }
  const enter=async n=>{
    await p.goto(origin+'/login')
    await p.locator('#login-identifier').fill(mail(n))
    await p.locator('#login-password').fill(password)
    await button('Sign In to MADEASI')
  }

  stage='synthetic users and approved hospitals'
  const hash=bcrypt.hashSync(password,10)
  const users={}
  for(const [n,role] of [[2,'SYSTEM_ADMIN'],[3,'PATIENT']]){
    users[n]=Number(sql("insert into users(email,phone,password_hash,role,email_verified_at,is_verified) values ('"+
      mail(n)+"','"+mobile(n)+"','"+hash+"','"+role+"',now(),true) returning id"))
  }
  const patientId=Number(sql("insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender) values ("+
    users[3]+",'MID-"+run+"','Synthetic Patient','2000-01-01','OTHER') returning id"))
  const admin=(await login(2)).accessToken,patient=(await login(3)).accessToken
  async function hospital(n){
    await api(route,null,201,form({...info,registration:info.registration+n,name:n===1?info.name:'Cedarway Clinic',address:n+' Willow Lane'},n))
    const owner=await verify(n)
    const {id}=await api(route+'/mine',owner)
    const decide=(status,revision)=>api(route+'/'+id+'/decision',admin,200,{status,revision,reason:'Local synthetic review'})
    await decide('UNDER_REVIEW',1)
    await decide('APPROVED',2)
    return {owner,id,decide}
  }
  const {owner,id,decide}=await hospital(1),other=await hospital(5)
  const path=doctorPath,roster=path+'/hospitals/'+id
  const names={4:'Dr Aditi Rao',6:'Dr Rohan Nair',7:'Dr Kiran Shah'}
  const register=(n,token,status=201)=>api(path,null,status,{...account(n),email:mail(n),name:names[n],token,role:'SYSTEM_ADMIN'})
  const invite={email:mail(4),name:names[4],specialization:'General Medicine',department:'Outpatient care',message:'Join our outpatient team.'}
  stage='invitation and duplicate'
  await api(roster+'/invite',other.owner,403,invite)
  await api(roster+'/invite',owner,200,invite)
  await api(roster+'/invite',owner,409,invite)
  const token=randomBytes(32).toString('base64url')
  const digest=createHash('sha256').update(token).digest('hex')
  const where=" where email='"+mail(4)+"' and hospital_id="+id
  sql("update doctor_invitations set token_hash='"+digest+"',expires_at=now()-interval '1 hour'"+where)
  await register(4,token,400)
  sql("update doctor_invitations set expires_at=now()+interval '1 hour'"+where)
  await register(6,token,400)
  stage='invitation acceptance'
  await p.goto(origin+'/register/doctor#token='+token)
  await p.getByText('Accept hospital invitation').waitFor()
  await shot('invitation')
  for(const [key,value] of Object.entries({name:names[4],email:mail(4),mobile:mobile(4),password,confirmation:password}))
    await p.locator('[name='+key+']').fill(value)
  await button('Accept invitation')
  await p.getByText('Verify your email',{exact:true}).waitFor()
  await register(4,token,400)
  await register(4,undefined,409)
  const doctor=await verify(4,'DOCTOR')
  await api('/doctors/me/profile',doctor,403)
  const mine=t=>api(path+'/mine',t)
  const user=(await mine(doctor)).user_id
  const week=Array.from({length:7},(_,i)=>({day:i+1,hours:{start:'09:00',end:'14:00',minutes:30,breaks:[]}}))
  const site={hospitalId:id,department:invite.department,fee:500,schedule:{week,revision:0,types:['REGULAR_OPD'],dates:[]}}
  const profile={authority:'Synthetic Council',year:2016,registration:'REG-'+run,qualification:'MBBS, MD',
    specialization:invite.specialization,experience:8,conditions:'Fever and cough',languages:'English, Hindi',
    biography:'General physician with eight years of experience.',services:'Outpatient consultations',site}
  const submit=(t,revision,data,status=200,bad=false)=>{
    const f=new FormData()
    f.set('details',new Blob([JSON.stringify(data)],{type:'application/json'}))
    for(const kind of ['registration','degree'])f.set(kind,new Blob([bad?'invalid':png],{type:'image/png'}),'synthetic.png')
    return api(path+'/mine?revision='+revision,t,status,f,'PUT')
  }
  stage='profile submission'
  await submit(doctor,0,{...profile,year:2100},400)
  await submit(doctor,0,profile,400,true)
  await submit(doctor,0,{...profile,site:{...site,hospitalId:other.id}},403)
  await enter(4)
  await p.getByText('Professional profile',{exact:true}).first().waitFor()
  await p.setViewportSize({width:390,height:850})
  await shot('credentials-mobile',p.locator('main'))
  for(const [name,value] of Object.entries(profile))if(name!=='site')await p.locator('form [name='+name+']').fill(String(value))
  await p.locator('[name=fee]').fill('500')
  await p.locator('[name=end]').fill('14:00')
  for(const d of [6,7])await p.locator('[name=day][value="'+d+'"]').check()
  for(const k of ['registration','degree'])await p.locator('[name=doc-'+k+']').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:png})
  const submitted=p.waitForResponse(r=>r.url().includes('/doctor-applications/mine?')&&r.request().method()==='PUT')
  await button('Submit application')
  assert.equal((await submitted).status(),200)
  const pending=await mine(doctor),docId=pending.documents[0].id,listing=pending.sites[0].id
  assert.equal(pending.sites[0].association_status,'PENDING_APPROVAL')
  for(const [who,code] of [[null,401],[patient,403],[owner,403],[admin,200],[doctor,200]]){
    const r=await api(path+'/documents/'+docId,who,code)
    if(code===200)assert.match(r.headers.get('cache-control'),/no-store/)
  }
  const decision=(id,status,revision,code=200,reason='Evidence reviewed',who=admin)=>
    api(path+'/'+id+'/decision',who,code,{status,revision,reason})
  const assign=(key,status,revision,code=200,who=owner,root=roster)=>
    api(root+'/'+key,who,code,{status,revision,department:'General Medicine',fee:550,reason:'Local roster review'},'PUT')
  const search=async()=> (await api('/search/doctors?hospitalId='+id,patient)).content
  const date=n=>new Date(Date.now()+86400000*n+19800000).toISOString().slice(0,10)
  const booking={patientId,hospitalId:id,doctorId:listing,appointmentDate:date(1),appointmentType:'REGULAR_OPD',slotTime:'09:00'}
  const book=(code,body=booking)=>api('/appointments',patient,code,body)
  stage='independent approval and access'
  await decision(user,'APPROVED',1,403,'Unauthorized',owner)
  await decision(user,'APPROVED',1,403,'Unauthorized',doctor)
  await assign(listing,'ACTIVE',0,403,other.owner)
  await assign(listing,'ACTIVE',0,403,other.owner,path+'/hospitals/'+other.id)
  await decision(user,'UNDER_REVIEW',1)
  await decision(user,'REJECTED',2,400,'')
  await decision(user,'CHANGES_REQUESTED',2,200,'Please attach an updated degree certificate.')
  await p.reload()
  await p.getByText('Changes requested',{exact:true}).first().waitFor()
  await shot('corrections-mobile',p.locator('main'))
  await submit(doctor,3,{...profile,site:null})
  assert.equal((await mine(doctor)).documents.length,4)
  await decision(user,'UNDER_REVIEW',4)
  await p.setViewportSize({width:1320,height:980})
  await p.evaluate(()=>sessionStorage.clear())
  await enter(1)
  await p.getByText('Doctors Management').waitFor()
  await p.locator('summary').filter({hasText:names[4]}).first().click()
  await shot('management',p.locator('section').filter({hasText:'Doctors Management'}).last())
  await assign(listing,'ACTIVE',0)
  await assign(listing,'ACTIVE',0,400)
  assert.equal((await search()).length,0)
  await book(400)
  await p.evaluate(()=>sessionStorage.clear())
  await enter(2)
  await button('Review doctor')
  await p.getByText('Decision reason or correction instructions').waitFor()
  await shot('review',p.locator('section').filter({hasText:'Doctor Applications'}).last())
  await decision(user,'APPROVED',5)
  await decision(user,'APPROVED',5,400)
  assert.equal((await search())[0].id,listing)
  for(const q of ['q=Willowbrook','location=Willow%20Lane']){
    const result=await api('/search/hospitals?'+q,patient)
    assert.equal(result.content.find(h=>h.id===id).doctorCount,1)
  }
  assert.ok((await api('/search/hospitals?q=Riverleaf',patient)).content.some(h=>h.demo&&h.doctorCount===3))
  console.log('Invitation, privacy, corrections, approval, isolation, discovery passed')

  stage='calendar and patient booking'
  const schedulePath='/doctors/me/schedule'
  const save=(revision,week,code=200)=>api(schedulePath,doctor,code,{...site.schedule,week,revision},'PUT')
  await save(1,[])
  await book(400)
  assert.equal((await search()).length,0)
  await save(2,week)
  const leavePath='/doctors/me/emergency-leave'
  const leave=(await api(leavePath,doctor,200,{date:date(1),expected:[]}))[0]
  await book(400)
  await api(leavePath+'/'+leave.id+'/withdraw',doctor,200,{})

  await p.evaluate(()=>sessionStorage.clear())
  await p.setViewportSize({width:820,height:1180})
  await enter(3)
  await p.waitForURL('**/dashboard/patient')
  await p.goto(origin+'/search/hospitals/'+id)
  await p.getByText('View Profile',{exact:true}).first().click()
  await p.getByRole('button',{name:'Book Appointment',exact:true}).waitFor()
  await shot('patient-profile')
  await button('Book Appointment')
  await p.locator('#visit-date').fill(date(1))
  await p.locator('fieldset button[aria-pressed]').first().click()
  const response=p.waitForResponse(r=>r.url().endsWith('/v1/appointments')&&r.request().method()==='POST')
  await p.getByRole('button',{name:'Confirm Appointment'}).click()
  const result=await response
  assert.equal(result.status(),201)
  const appt=await result.json()
  await p.waitForURL('**/dashboard/patient')
  await p.locator('#my-appointments').getByText(/Willowbrook/).first().waitFor()
  await shot('booking')
  stage='suspension and preservation'
  const affected=await book(201,{...booking,slotTime:'12:00'})
  await assign(listing,'INACTIVE',1)
  assert.ok((await api(roster,owner)).affected.some(a=>a.id===affected.id))
  const cancellation=roster+'/'+listing+'/visits/'+affected.id+'/cancel'
  const reason={revision:2,reason:'Synthetic patient agreed'}
  await api(cancellation,other.owner,403,reason)
  await api(cancellation,owner,200,reason)
  await api(cancellation,owner,400,reason)
  assert.equal((await api('/appointments/'+affected.id,patient)).status,'CANCELLED')
  assert.equal((await search()).length,0)
  await book(400,{...booking,slotTime:'11:00'})
  assert.equal((await api('/appointments/'+appt.id,patient)).status,appt.status)
  await api('/appointments/'+appt.id+'/reschedule',patient,400,{appointmentDate:date(1),slotTime:'11:00'},'PATCH')
  await assign(listing,'ACTIVE',2)
  await decision(user,'SUSPENDED',6)
  await api('/doctors/me/profile',doctor,403)
  await book(400)
  await decision(user,'APPROVED',7)
  await decide('SUSPENDED',3)
  await book(400)
  assert.equal((await search()).length,0)
  await decide('APPROVED',4)
  await api('/appointments/'+appt.id+'/reschedule',patient,200,{appointmentDate:date(1),slotTime:'11:00'},'PATCH')
  await api('/appointments/'+appt.id+'/cancel',patient,200,null,'PATCH')
  const race=await Promise.all([1,2].map(()=>fetch(base+'/appointments',{method:'POST',
    headers:{Authorization:'Bearer '+patient,'Content-Type':'application/json'},body:JSON.stringify(booking)})))
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409])
  console.log('Calendar, emergency leave, booking, suspension, retention, rescheduling and concurrency passed')

  stage='multiple hospitals'
  const another={...site,hospitalId:other.id,fee:710}
  await api(path+'/sites',doctor,409,another)
  const afternoon=week.map(w=>({...w,hours:{...w.hours,start:'15:00',end:'18:00'}}))
  await api(path+'/sites',doctor,200,{...another,schedule:{...site.schedule,week:afternoon}})
  const second=(await mine(doctor)).sites[1].id
  await assign(second,'ACTIVE',0,200,other.owner,path+'/hospitals/'+other.id)
  await save(3,afternoon,409)
  await book(400,{...booking,hospitalId:other.id,doctorId:second})
  await book(201,{...booking,hospitalId:other.id,doctorId:second,slotTime:'15:00'})
  assert.equal((await mine(doctor)).sites.filter(s=>s.operational).length,2)
  stage='self-registration'
  await register(6)
  const self=await verify(6,'DOCTOR'),selfId=(await mine(self)).user_id
  await api(path+'/documents/'+docId,self,403)
  await submit(self,0,{...profile,registration:'reg '+run},409)
  assert.ok((await api(path+'/hospitals?q=Willow',self)).some(h=>h.id===id))
  await submit(self,0,{...profile,registration:'ABC-'+run})
  const requested=(await mine(self)).sites[0]
  assert.equal(requested.association_status,'REQUESTED')
  await decision(selfId,'UNDER_REVIEW',1)
  await decision(selfId,'APPROVED',2)
  await book(400,{...booking,doctorId:requested.id})
  await assign(requested.id,'ACTIVE',0)
  await book(201,{...booking,doctorId:requested.id})
  assert.equal((await search()).length,2)
  await register(7)
  const declined=await verify(7,'DOCTOR')
  await submit(declined,0,{...profile,registration:'DEF-'+run})
  const third=await mine(declined)
  await assign(third.sites[0].id,'REJECTED',0)
  await decision(third.user_id,'UNDER_REVIEW',1)
  await decision(third.user_id,'REJECTED',2,200,'Synthetic documents declined')
  assert.equal((await mine(declined)).status,'REJECTED')
  console.log('Multiple hospitals, conflicting schedules, duplicate credentials, self-registration, rejection and booking passed')

  stage='live queue'
  await p.evaluate(()=>sessionStorage.clear())
  await p.setViewportSize({width:1280,height:1024})
  let frames=0
  p.on('websocket',socket=>socket.on('framereceived',({payload})=>{if(String(payload).includes('MESSAGE'))frames++}))
  await enter(4)
  await p.getByText('Pause queue',{exact:true}).waitFor()
  stage='WebSocket connection'
  await p.getByText(/Live updates/).first().waitFor()
  stage='WebSocket invalidation'
  const before=frames
  await api('/doctors/me/queue-paused?paused=true',doctor,200,null,'PUT')
  await p.getByText('Resume queue',{exact:true}).waitFor()
  assert.ok(frames>before)
  await button('Resume queue')
  await p.getByText('Pause queue',{exact:true}).waitFor()
  const time=new Date(Date.now()+19800000)
  if(time.getUTCHours()<13){
    stage='live patient tracking'
    const today=await book(201,{...booking,appointmentDate:date(0),slotTime:'13:30'})
    const visit=await browser.newPage({viewport:{width:1280,height:1024}})
    visit.setDefaultTimeout(9000)
    await visit.goto(origin+'/login')
    await visit.locator('#login-identifier').fill(mail(3))
    await visit.locator('#login-password').fill(password)
    await visit.getByRole('button',{name:'Sign In to MADEASI'}).click()
    await visit.getByText(/Queue position/).first().waitFor()
    await shot('doctor-portal')
    await button('Call next')
    await visit.getByText(/Your turn/).first().waitFor()
    await shot('live-queue',visit.locator('#my-appointments'))
    await button('Complete')
    await p.getByText(/updated to COMPLETED/).waitFor()
    assert.equal((await api('/appointments/'+today.id,patient)).status,'COMPLETED')
    await visit.close()
    console.log('Live patient tracking and completion passed')
  }else await shot('doctor-portal')
  const switched=p.waitForResponse(r=>r.url().includes('/appointments/queue?hospitalId='+other.id+'&')&&r.status()===200)
  await p.getByLabel('Working hospital').selectOption(String(second))
  await switched
  await p.close()
  const fresh=(await login(4)).accessToken
  assert.ok((await api('/notifications/user/'+user,fresh)).content.some(n=>n.notificationType==='DOCTOR_APPLICATION'))
  await submit(doctor,8,{...profile,site:null,qualification:'MBBS, MS'})
  assert.equal((await mine(doctor)).status,'PENDING_VERIFICATION')
  assert.equal((await search()).length,1)
  assert.ok(Number(sql("select count(*) from audit_logs where target_table='doctor_applications' and actor_user_id="+users[2]))>=7)
  console.log('WebSocket queue refresh, persistent notices, audit, re-verification passed')
  stage='throttling'
  for(let i=0;i<42;i++){
    const res=await fetch(base+roster+'/invite',{method:'POST',headers:{Authorization:'Bearer '+owner,'Content-Type':'application/json'},body:'{}'})
    if(res.status===429)break
    assert.equal(res.status,400)
    assert.ok(i<41)
  }
  await register(7,undefined,429)
  console.log('Shared invitation and registration limits passed')

}
main().catch(e=>{console.error(stage,e.message.split('\n')[0].slice(0,180));process.exitCode=1}).finally(async()=>{
  if(browser)await browser.close()
  if(process.env.DAY20_PROVIDER==='mock')cleanup()
})
