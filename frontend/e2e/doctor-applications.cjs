// Run only against the isolated QA backend in mock mode with disposable identities.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {randomBytes,createHash}=require('node:crypto')
const {chromium}=require('playwright')
const bcrypt=require('bcryptjs')
const fs=require('node:fs')
const {setTimeout:delay}=require('node:timers/promises')
const doctorPath='/doctor-applications'
const database=process.env.RECEPTION_QA_DB
assert.match(database||'',/^madeasi_reception_qa_[0-9]+$/)
const origin='http://127.0.0.1:5173', base=origin+'/api/v1'
const route='/hospital-applications'
const run='day20'+randomBytes(5).toString('hex')
const password=randomBytes(22).toString('hex')+'Aa!'
const mail=n=>run+n+'@example.test'
const mobile=n=>'8'+n+String(parseInt(run.slice(-6),16)).padStart(8,'0')
const sql=input=>execFileSync('C:/Program Files/PostgreSQL/17/bin/psql.exe',
  ['-X','-w','-h','127.0.0.1','-U','postgres','-d',database,'-Atq','-v','ON_ERROR_STOP=1'],
  {input,encoding:'utf8',stdio:'pipe',env:{...process.env,PGPASSWORD:process.env.DB_PASSWORD}}).trim()
const pictures=process.env.DAY20_PICTURES||'docs/day-20/'
const account=n=>({mobile:mobile(n),adminEmail:mail(n),password,confirmation:password})
const info={name:'Willowbrook Medical Centre',hospitalType:'PRIVATE',registration:'MH-20-'+run.slice(5),
  established:'2012',description:'Synthetic outpatient centre for local review.',departments:'General Medicine, Cardiology',
  opens:'09:00',closes:'23:30',emergency:false,state:'Uttar Pradesh',city:'Noida',locality:'Willow Lane',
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
async function verify(n,role='HOSPITAL_ADMIN',confirm) {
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
  if(confirm)await confirm(token)
  else await api('/auth/verify-email',t,204,{token})
  await api('/auth/verify-email',t,400,{token})
  return role==='DOCTOR'?(await login(n)).accessToken:t
}
let browser, stage, server
async function main(){
  assert.equal(process.env.DAY20_PROVIDER,'mock')
  const port=process.env.QA_BACKEND_PORT||'18127'
  assert.match(port,/^18[0-9]{3}$/)
  const {preview}=await import('vite')
  server=await preview({root:require('node:path').resolve(__dirname,'..'),configFile:false,preview:{
    port:5173,strictPort:true,host:'127.0.0.1',proxy:{'/api':{target:'http://127.0.0.1:'+port,ws:true,changeOrigin:true}}}})
  fs.mkdirSync(pictures,{recursive:true})
  stage='launch'
  browser=await chromium.launch({channel:'chrome',headless:true})
  const p=await browser.newPage({viewport:{width:1366,height:1130}})
  p.setDefaultTimeout(30000)
  const errors=[]
  p.on('dialog',d=>d.accept())
  p.on('pageerror',e=>errors.push(e.name))
  p.on('response',r=>{if(r.status()>=400)console.log('Browser HTTP',r.status(),new URL(r.url()).pathname)})
  const button=name=>p.getByRole('button',{name,exact:true}).click()
  const shot=async(name,locator=p)=>{
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+name)
    if(name.endsWith('-mobile'))await p.screenshot({fullPage:true,path:pictures+name+'.png'})
    else await locator.screenshot({path:pictures+name+'.png'})
  }
  const enter=async (n,ready=false)=>{
    if(!ready)await p.goto(origin+'/login')
    await p.locator('#login-identifier').fill(mail(n))
    await p.locator('#login-password').fill(password)
    await button('Sign In to MADEASI')
  }
  async function verifyDoctor(n,signedIn=false){
    return verify(n,'DOCTOR',async secret=>{
      await p.goto(origin+'/verify-email#token='+secret)
      if(!signedIn){
        await p.locator('[name=identifier]').fill(mail(n))
        await p.locator('#verify-password').fill(password)
        await button('Sign in to continue')
      }
      await button('Verify email')
      await p.waitForURL(origin+'/login')
      await p.getByText('Email verified successfully.').waitFor()
      assert.equal(await p.getByRole('button',{name:'Doctor / Admin'}).getAttribute('aria-pressed'),'true')
      assert.ok(await p.evaluate(()=>!sessionStorage.getItem('madeasi_auth_token')))
      await shot('verified-login')
      await enter(n,true)
      await p.waitForURL(origin+'/doctor/onboarding')
      await p.getByRole('heading',{name:'Professional profile'}).waitFor()
    })
  }
  const next=()=>button('Save and continue')
  async function attach(){
    for(const k of ['registration','degree'])await p.locator('[name=doc-'+k+']').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:png})
  }

  if(process.env.DAY221_DIRECTORY_ONLY){
    stage='retained hospital selection'
    await api(doctorPath,null,201,{...account(6),email:mail(6),name:'Synthetic Demo Doctor'})
    await verifyDoctor(6)
    for(const [name,value] of Object.entries({authority:'Synthetic Council',year:2016,registration:'TEST-'+run,
      qualification:'Synthetic qualification',specialization:'General Medicine',experience:2,
      conditions:'Synthetic conditions',languages:'English',biography:'Test profile',services:'Test visits'}))
      await p.locator('form [name='+name+']').fill(String(value))
    await next()
    await require('./hospital-eligibility.cjs').retained(p)
    return
  }
  stage='synthetic users and approved hospitals'
  const hash=bcrypt.hashSync(password,10)
  const users={}
  for(const [n,role] of [[2,'SYSTEM_ADMIN'],[3,'PATIENT'],[9,'PATIENT']]){
    users[n]=Number(sql("insert into users(email,phone,password_hash,role,email_verified_at,is_verified) values ('"+
      mail(n)+"','"+mobile(n)+"','"+hash+"','"+role+"',now(),true) returning id"))
  }
  const patientId=Number(sql("insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender) values ("+
    users[3]+",'MID-"+run+"','Synthetic Patient','2000-01-01','OTHER') returning id"))
  const admin=(await login(2)).accessToken,patient=(await login(3)).accessToken
  sql("insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender) values ("+
    users[9]+",'MID-X"+run+"','Second Synthetic Patient','2001-01-01','OTHER')")
  const outsider=(await login(9)).accessToken
  async function hospital(n){
    await api(route,null,201,form({...info,registration:info.registration+n,name:n===1?info.name:'Cedarway Clinic',address:n+' Willow Lane '+run},n))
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
  stage='doctor verification and sign-in'
  const doctor=await verifyDoctor(4)
  await api('/doctors/me/profile',doctor,403)
  await api('/doctors/me/calendar?start=2027-01-01&days=1',doctor,403)
  await api('/doctors/me/queue-paused',doctor,403)
  for(const url of ['/profile','/dashboard/doctor']){
    await p.goto(origin+url)
    await p.waitForURL(origin+'/doctor/onboarding')
    assert.equal(await p.getByText('Pause queue',{exact:true}).count(),0)
  }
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
  await p.getByRole('heading',{name:'Professional profile'}).waitFor()
  await p.setViewportSize({width:390,height:850})
  await shot('credentials-mobile',p.locator('main'))
  for(const [name,value] of Object.entries(profile))if(name!=='site')await p.locator('form [name='+name+']').fill(String(value))
  await next()
  await p.locator('[name=fee]').waitFor()
  assert.equal((await mine(doctor)).draft.registration,profile.registration)
  assert.equal((await api(path+'/'+user,admin)).draft,undefined)
  await api(path+'/mine/draft?revision=0',doctor,400,profile,'PUT')
  await api(path+'/mine/draft?revision=1',patient,403,profile,'PUT')
  await api(path+'/mine/draft?revision=1',doctor,403,{...profile,site:{...site,hospitalId:other.id}},'PUT')
  await p.evaluate(()=>sessionStorage.clear())
  await enter(4)
  await p.waitForURL(origin+'/doctor/onboarding')
  assert.equal(await p.locator('[name=department]').inputValue(),invite.department)
  await p.locator('#hospital-choice article').waitFor()
  assert.equal(await p.locator('[name=hospitalId]').inputValue(),String(id))
  await p.locator('[name=fee]').fill('500')
  await p.locator('[name=end]').fill('14:00')
  for(const d of [6,7])await p.locator('[name=day][value="'+d+'"]').check()
  await next()
  await p.getByText('Private documents',{exact:true}).waitFor()
  await p.reload()
  await p.getByText('Private documents',{exact:true}).waitFor()
  await shot('documents-mobile')
  await attach()
  const submitted=p.waitForResponse(r=>r.url().includes('/doctor-applications/mine?')&&r.request().method()==='PUT')
  await button('Submit application')
  assert.equal((await submitted).status(),200)
  const pending=await mine(doctor),docId=pending.documents[0].id,listing=pending.sites[0].id
  assert.equal(pending.draft,undefined)
  assert.equal(pending.revision,3)
  await p.getByText('Verification pending',{exact:true}).waitFor()
  await api(path+'/mine/draft?revision=3',doctor,400,profile,'PUT')
  console.log('Verified login, direct URL and API restrictions, owner-only draft, resume and submission passed')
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
  await decision(user,'UNDER_REVIEW',3)
  await decision(user,'REJECTED',4,400,'')
  await decision(user,'CHANGES_REQUESTED',4,200,'Please attach an updated degree certificate.')
  await p.reload()
  await p.getByText('Changes requested',{exact:true}).first().waitFor()
  await shot('corrections-mobile',p.locator('main'))
  await next()
  await p.getByText('Private documents',{exact:true}).waitFor()
  await p.reload()
  await attach()
  await button('Resubmit for review')
  await p.getByText('Verification pending',{exact:true}).waitFor()
  assert.equal((await mine(doctor)).documents.length,4)
  await decision(user,'UNDER_REVIEW',7)
  await p.setViewportSize({width:1320,height:980})
  await p.evaluate(()=>sessionStorage.clear())
  await enter(1)
  await p.getByText('Doctors Management').waitFor()
  await p.locator('summary').filter({hasText:names[4]}).first().click()
  await shot('management',p.locator('section').filter({hasText:'Doctors Management'}).last())
  if(process.env.DAY221_CHECKS)await require('./hospital-eligibility.cjs').capture(p,p.locator('section').filter({hasText:'Doctors Management'}).last(),'association-review')
  await assign(listing,'ACTIVE',0)
  await assign(listing,'ACTIVE',0,400)
  assert.equal((await search()).length,0)
  await book(400)
  await p.evaluate(()=>sessionStorage.clear())
  stage='administrative review'
  await enter(2)
  await p.getByRole('button',{name:'Review doctor',exact:true}).first().waitFor()
  await p.getByLabel('Name or registration number').fill(profile.registration)
  await button('Search applications')
  await p.getByText(profile.registration,{exact:false}).first().waitFor()
  await p.getByRole('button',{name:'Review doctor',exact:true}).nth(1).waitFor({state:'detached'})
  await button('Review doctor')
  await p.getByText('Decision reason or correction instructions').waitFor()
  await shot('review',p.locator('section').filter({hasText:'Doctor Applications'}).last())
  await decision(user,'APPROVED',8)
  await decision(user,'APPROVED',8,400)
  assert.equal((await search())[0].id,listing)
  for(const q of ['q=Willowbrook','location=Willow%20Lane']){
    const result=await api('/search/hospitals?'+q,patient)
    assert.equal(result.content.find(h=>h.id===id).doctorCount,1)
  }
  if(Number(sql("select count(*) from hospitals where name like 'Riverleaf%'")))assert.ok((await api('/search/hospitals?q=Riverleaf',patient)).content.some(h=>h.demo&&h.doctorCount===3))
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
  await decision(user,'SUSPENDED',9)
  await api('/doctors/me/profile',doctor,403)
  await book(400)
  await decision(user,'APPROVED',10)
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
  const afternoon=week.map(w=>({...w,hours:{...w.hours,start:'15:00',end:'23:30'}}))
  await api(path+'/sites',doctor,200,{...another,schedule:{...site.schedule,week:afternoon}})
  const second=(await mine(doctor)).sites[1].id
  await assign(second,'ACTIVE',0,200,other.owner,path+'/hospitals/'+other.id)
  await save(3,afternoon,409)
  await book(400,{...booking,hospitalId:other.id,doctorId:second})
  await book(201,{...booking,hospitalId:other.id,doctorId:second,slotTime:'15:00'})
  assert.equal((await mine(doctor)).sites.filter(s=>s.operational).length,2)
  stage='self-registration'
  await p.evaluate(()=>sessionStorage.clear())
  await p.goto(origin+'/register/doctor')
  for(const [key,value] of Object.entries({name:names[6],email:mail(6),mobile:mobile(6),password,confirmation:password}))
    await p.locator('[name='+key+']').fill(value)
  await button('Create doctor account')
  await p.getByRole('link',{name:'Sign in to continue'}).click()
  await enter(6,true)
  await p.waitForURL(origin+'/verification-pending')
  const self=await verifyDoctor(6,true),selfId=(await mine(self)).user_id
  await api(path+'/documents/'+docId,self,403)
  await submit(self,0,{...profile,registration:'reg '+run},409)
  assert.ok((await api(path+'/hospitals?q=Willow',self)).some(h=>h.id===id))
  for(const [name,value] of Object.entries({...profile,registration:'ABC-'+run}))if(name!=='site')await p.locator('form [name='+name+']').fill(String(value))
  await next()
  if(process.env.DAY221_CHECKS){
    stage='eligibility checks'
    await require('./hospital-eligibility.cjs').check({api,sql,p,path,patient,self,other,profile,run})
  }
  await p.getByLabel('Search by name or location').fill('Willow')
  await p.locator('select[name=hospitalId] option[value="'+id+'"]').waitFor({state:'attached'})
  await p.locator('select[name=hospitalId]').selectOption(String(id))
  await p.locator('[name=department]').fill('General Medicine')
  await p.locator('[name=fee]').fill('500')
  await p.locator('[name=end]').fill('23:30')
  for(const d of [6,7])await p.locator('[name=day][value="'+d+'"]').check()
  await next()
  await p.getByText('Private documents',{exact:true}).waitFor()
  await button('Back')
  await p.locator('select[name=hospitalId] option[value="'+id+'"]').waitFor({state:'attached'})
  assert.equal(await p.locator('select[name=hospitalId]').inputValue(),String(id))
  await button('Back')
  await p.locator('form [name=qualification]').fill('MBBS, MS')
  await next()
  await p.getByText('Private documents',{exact:true}).waitFor()
  const edited=(await mine(self)).draft
  assert.equal(edited.qualification,'MBBS, MS')
  assert.equal(edited.site.hospitalId,id)
  assert.equal(edited.site.schedule.week.length,7)
  await attach()
  await button('Submit application')
  await p.getByText('Verification pending',{exact:true}).waitFor()
  const requested=(await mine(self)).sites[0]
  assert.equal(requested.association_status,'REQUESTED')
  await decision(selfId,'UNDER_REVIEW',4)
  await decision(selfId,'APPROVED',5)
  await p.reload()
  await p.getByText(/Hospital approval is pending/).waitFor()
  await api('/doctors/me/profile',self,403)
  await book(400,{...booking,doctorId:requested.id})
  await assign(requested.id,'ACTIVE',0)
  await p.goto(origin+'/doctor/onboarding')
  await p.waitForURL(origin+'/dashboard/doctor')
  await p.evaluate(()=>sessionStorage.clear())
  await enter(6)
  await p.waitForURL(origin+'/dashboard/doctor')
  await p.getByRole('heading',{name:'Waiting for Next Patient'}).waitFor()
  // The race winner already owns this patient/time on the first doctor's calendar.
  await book(409,{...booking,doctorId:requested.id})
  await book(201,{...booking,doctorId:requested.id,appointmentDate:date(2)})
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
  // The separate checkup-first suite exercises the current clinical workflow.
  if(process.env.QA_ONBOARDING_ONLY==='1') return

  async function deskAt(hospitalId,token,n) {
    const email=mail(n)
    const {temporaryPassword}=await api('/hospital-admin/'+hospitalId+'/receptionists',token,201,
      {email,fullName:'Synthetic Reception',phone:mobile(n)})
    const staff=(await api('/auth/login',null,200,{identifier:email,password:temporaryPassword,newPassword:password})).accessToken
    return {
      async arrive(a){
        const booking={id:a.id,phone:mobile(3)}
        const found=await api('/reception/verify',staff,200,booking)
        assert.equal(found.patient_id,patientId)
        assert.ok((await api('/reception/check-in',staff,200,{booking,patientId,verified:true})).token)
      },
      async call(a){assert.equal((await api('/reception/doctors/'+a.doctorId+'/next',staff,200,{})).id,a.id)},
      async depart(a){assert.equal((await api('/reception/'+a.id+'/depart',staff,200,{})).status,'VISIT_COMPLETED')}
    }
  }
  const desk=await deskAt(id,owner,0),remote=await deskAt(other.id,other.owner,8)
  const clinical=require('./consultations.cjs')({api,desk,sql,base,origin,patient,outsider,doctor,self,owner,admin,
    p,browser,mail,password,button,errors,patientId,id,other,second,requested,appt,date,decision,selfId,
    stage:name=>{stage='Clinical / '+name}})
  await clinical.firstVisit()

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
  const switchSite=async()=>{
    const switched=p.waitForResponse(r=>r.url().includes('/appointments/queue?hospitalId='+other.id+'&')&&r.status()===200)
    await p.getByLabel('Working hospital').selectOption(String(second))
    await switched
  }
  await switchSite()
  if(time.getUTCHours()*60+time.getUTCMinutes()<22*60+30){
    stage='live patient tracking'
    const today=await book(201,{...booking,appointmentDate:date(0),hospitalId:other.id,doctorId:second,slotTime:'23:00'})
    await remote.arrive(today)
    const visit=clinical.patientPage()
    await visit.getByText(/Queue position/).first().waitFor()
    await shot('doctor-portal')
    await remote.call(today)
    await visit.getByText(/Your turn/).first().waitFor()
    await shot('live-queue',visit.locator('#my-appointments'))
    await button('Start Consultation')
    await clinical.secondVisit(today)
    await remote.depart(today)
    assert.equal((await api('/appointments/'+today.id,patient)).status,'VISIT_COMPLETED')
    await visit.close()
    console.log('Live patient tracking and completion passed')
  }else throw Error('The last available same-day test slot has passed.')
  await p.close()
  const fresh=(await login(4)).accessToken
  assert.ok((await api('/notifications/user/'+user,fresh)).content.some(n=>n.notificationType==='DOCTOR_APPLICATION'))
  await submit(doctor,11,{...profile,site:null,qualification:'MBBS, MS'})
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
  assert.deepEqual(errors,[])
  console.log('Shared invitation and registration limits passed')

}
main().catch(e=>{console.error(stage,e.message.split('\n')[0].slice(0,180),e.stack.match(/(?:consultations|prescriptions|hospital-eligibility|doctor-applications)\.cjs:\d+/)?.[0]||'');process.exitCode=1}).finally(async()=>{
  if(browser)await browser.close()
  await server?.close()
})
