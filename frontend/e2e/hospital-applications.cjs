// Synthetic QA only. Dispose of the isolated database after the suite.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {randomBytes,createHash}=require('node:crypto')
const {chromium}=require('playwright')
const bcrypt=require('bcryptjs')
const fs=require('node:fs')
const {setTimeout:delay}=require('node:timers/promises')
const database=process.env.RECEPTION_QA_DB
assert.match(database||'',/^madeasi_reception_qa_[0-9]+$/)
const origin='http://127.0.0.1:5173', base=origin+'/api/v1'
const route='/hospital-applications'
const run='day19'+randomBytes(5).toString('hex')
const password=randomBytes(22).toString('hex')+'Aa!'
const mail=n=>run+n+'@example.test'
const mobile=n=>'9'+n+String(parseInt(run.slice(-6),16)).padStart(8,'0')
const sql=input=>execFileSync('C:/Program Files/PostgreSQL/17/bin/psql.exe',
  ['-X','-w','-h','127.0.0.1','-U','postgres','-d',database,'-Atq','-v','ON_ERROR_STOP=1'],
  {input,encoding:'utf8',stdio:'pipe',env:{...process.env,PGPASSWORD:process.env.DB_PASSWORD}}).trim()
const pictures=process.env.DAY19_PICTURES||'docs/day-19/'
const account=n=>({mobile:mobile(n),adminEmail:mail(n),password,confirmation:password})
const info={name:'Willowbrook Medical Centre',hospitalType:'PRIVATE',registration:'MH-19-'+run.slice(5),
  established:'2012',description:'Synthetic outpatient centre for local review.',departments:'General Medicine, Cardiology',
  opens:'09:00',closes:'18:00',emergency:false,state:'Uttar Pradesh',city:'Noida',locality:'Willow Lane',
  address:'14 Willow Lane',pin:'201301',latitude:null,longitude:null,email:'office@example.test',
  phone:mobile(8),website:'',representative:'Aarav Kapoor'}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const doc={name:'synthetic.png',mimeType:'image/png',buffer:png}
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
  await api((role==='DOCTOR'?'/doctor-applications':route)+'/mine',t,403)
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
let browser, stage, server
async function main(){
  assert.equal(process.env.DAY19_PROVIDER,'mock')
  const port=process.env.QA_BACKEND_PORT
  assert.match(port||'',/^18[0-9]{3}$/)
  const {preview}=await import('vite')
  server=await preview({root:require('node:path').resolve(__dirname,'..'),configFile:false,preview:{
    port:5173,strictPort:true,host:'127.0.0.1',proxy:{'/api':{target:'http://127.0.0.1:'+port,ws:true,changeOrigin:true}}}})
  fs.mkdirSync(pictures,{recursive:true})
  stage='launch'
  browser=await chromium.launch({channel:'chrome',headless:true})
  const p=await browser.newPage({viewport:{width:1366,height:1130}})
  p.setDefaultTimeout(30000)
  p.on('dialog',d=>d.accept())
  p.on('pageerror',e=>console.log('React error',e.name))
  p.on('response',r=>{if(r.status()>=400)console.log('Browser HTTP',r.status(),new URL(r.url()).pathname)})
  const button=name=>p.getByRole('button',{name,exact:true}).click()
  const shot=async(name,locator=p)=>{
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+name)
    await locator.screenshot({path:pictures+name+'.png'})
  }
  const enter=async n=>{
    await p.goto(origin+'/login')
    await p.locator('#login-identifier').fill(mail(n))
    await p.locator('#login-password').fill(password)
    await button('Sign In to MADEASI')
  }
  stage='registration'
  await p.goto(origin+'/login')
  await button('Join MADEASI')
  await p.getByText('Register Your Hospital').click()
  await p.getByText('Opening time (IST)').waitFor()
  await shot('registration')
  const data={...info,...account(1)}
  for(let i=0;i<3;i++){
    for(const field of await p.locator('form [name]').all()){
      const key=await field.getAttribute('name')
      if(!data[key])continue
      if(key==='hospitalType')await field.selectOption(data[key])
      else await field.fill(data[key])
    }
    await button('Continue')
  }
  stage='documents'
  for(const k of kinds)await p.locator('[name='+k+']').setInputFiles(doc)
  await p.locator('form [type=checkbox]').check()
  await p.setViewportSize({width:390,height:900})
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  await p.screenshot({path:pictures+'documents-mobile.png',fullPage:true})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await button('Submit application')
  await p.getByText('Application submitted',{exact:true}).waitFor()
  console.log('Registration and uploads passed')
  stage='synthetic staff and patient'
  const hash=bcrypt.hashSync(password,10)
  const users={}
  for(const [n,role] of [[2,'SYSTEM_ADMIN'],[3,'PATIENT']]){
    users[n]=Number(sql("insert into users(email,phone,password_hash,role,email_verified_at,is_verified) values ('"+
      mail(n)+"','"+mobile(n)+"','"+hash+"','"+role+"',now(),true) returning id"))
  }
  const patientId=Number(sql("insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender) values ("+
    users[3]+",'MID-"+run+"','Synthetic Patient','2000-01-01','OTHER') returning id"))
  const admin=(await login(2)).accessToken,patient=(await login(3)).accessToken
  const details=async(id)=>api(route+'/'+id,admin)
  const decide=(id,status,revision,code=200,reason='Synthetic local review')=>api(route+'/'+id+'/decision',admin,code,{status,revision,reason})
  const search=q=>api('/search/hospitals?'+q,patient)
  const options=async()=> (await api('/search/options',patient)).hospitals
  const rows=await api(route+'?name=willow&city=noida&status=PENDING_VERIFICATION',admin)
  const id=rows.find(r=>r.registration===info.registration || r.name===info.name)?.id
  assert.ok(id)
  stage='verification'
  await decide(id,'UNDER_REVIEW',1,400)
  const owner=await verify(1)
  let item=await api(route+'/mine',owner)
  assert.equal(item.status,'PENDING_VERIFICATION')
  assert.equal(item.documents.length,3)
  await api('/hospitals/'+id,patient,404)
  await api('/hospitals/admin/'+(await login(1)).user.id,owner,403)
  assert.ok(!(await search('q=Willowbrook')).content.some(h=>h.id===id))
  assert.ok(!(await options()).some(h=>h.id===id))
  await api(route+'/'+id+'/decision',owner,403,{status:'APPROVED',revision:1,reason:'No'})
  await api(route+'/'+id+'/documents/licence',null,401)
  await api(route+'/'+id+'/documents/licence',patient,403)
  assert.match((await api(route+'/'+id+'/documents/licence',admin)).headers.get('cache-control'),/no-store/)
  await enter(1)
  await p.getByText('Private documents').waitFor()
  await shot('status-mobile',p.locator('main'))
  console.log('Verification, privacy, pending exclusion passed')
  stage='invalid, duplicate, draft'
  const second={...info,name:'Birch Hill Clinic',registration:info.registration+'-B'}
  await api(route,null,400,form({...second,pin:'000'},5))
  await api(route,null,400,form(second,5,true))
  await api(route,null,409,form({...second,registration:info.registration.replaceAll('-','')},5))
  await api(route+'?draft=true',null,201,form(second,5))
  const other=await verify(5)
  const draft=await api(route+'/mine',other)
  assert.equal(draft.status,'DRAFT')
  await api(route+'/'+id+'/documents/licence',other,403)
  await api(route+'/mine?revision=1',other,200,form(second),'PUT')
  await decide(draft.id,'UNDER_REVIEW',2)
  await decide(draft.id,'REJECTED',3,400,' ')
  await decide(draft.id,'REJECTED',3,200,'Licence could not be confirmed')
  assert.equal((await search('q=Birch')).content.length,0)
  stage='correction and approval'
  await decide(id,'UNDER_REVIEW',1)
  await decide(id,'CHANGES_REQUESTED',2,200,'Please update the contact number.')
  await api(route+'/mine?revision=3',owner,200,form({...info,phone:mobile(9)}),'PUT')
  await decide(id,'UNDER_REVIEW',4)
  assert.equal((await details(id)).phone,mobile(9))
  const review=await browser.newPage({viewport:{width:1280,height:1520}})
  review.setDefaultTimeout(30000)
  review.on('dialog',d=>d.accept())
  await review.goto(origin+'/login')
  await review.locator('#login-identifier').fill(mail(2))
  await review.locator('#login-password').fill(password)
  await review.getByRole('button',{name:'Sign In to MADEASI'}).click()
  const section=review.locator('section').filter({hasText:'Hospital Applications'}).first()
  await section.getByRole('button',{name:'Review application'}).first().waitFor()
  await section.screenshot({path:pictures+'applications.png'})
  await section.getByRole('button',{name:'Review application'}).first().click()
  await section.locator('textarea').fill('Synthetic local review complete')
  await review.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  await section.screenshot({path:pictures+'review.png'})
  await section.getByRole('button',{name:'Approve',exact:true}).click()
  await section.getByText('Suspend',{exact:true}).waitFor()
  await decide(id,'APPROVED',5,400)
  await p.setViewportSize({width:1366,height:980})
  await p.reload()
  await p.getByText('Application approved',{exact:true}).first().waitFor()
  await p.getByText(/Hospital Doctors/).waitFor()
  await shot('activated')
  await api('/hospitals/'+draft.id+'/beds',owner,403,{totalBeds:6},'PATCH')
  await api(route+'/'+draft.id+'/documents/licence',owner,403)
  await api('/users?role=DOCTOR',owner,403)
  await api('/hospitals',owner,403,{...info,registrationNumber:info.registration+'-C',addressLine:info.address,
    pincode:info.pin,adminUserId:(await login(1)).user.id})
  assert.ok(!(await api('/hospitals/'+id,patient)).registrationNumber)
  await api(route+'/mine?revision=6',owner,200,(()=>{const v=form({...info,opens:'08:00'});kinds.forEach(k=>v.delete(k));return v})(),'PUT')
  console.log('Duplicate, invalid, draft, rejection, correction, approval, activation passed')

  stage='patient discovery'
  for(const query of ['q=Willowbrook','location=Willow%20Lane','q=Willow&location=Noida']){
    const h=(await search(query)).content.find(h=>h.id===id)
    assert.equal(h.doctorCount,0)
    assert.equal(h.openingHours,'08:00 - 18:00')
  }
  assert.ok((await options()).some(h=>h.id===id))
  if(Number(sql("select count(*) from hospitals where name like 'Riverleaf%'")))
    assert.ok((await search('q=Riverleaf')).content.some(h=>h.demo))
  const visit=await browser.newPage({viewport:{width:820,height:1180}})
  visit.setDefaultTimeout(30000)
  await visit.goto(origin+'/login')
  await visit.locator('#login-identifier').fill(mail(3))
  await visit.locator('#login-password').fill(password)
  await visit.getByRole('button',{name:'Sign In to MADEASI'}).click()
  await visit.waitForURL('**/dashboard/patient')
  const finder=visit.getByRole('region',{name:'Find Doctors & Hospitals'})
  await finder.getByRole('button',{name:'Noida',exact:true}).click()
  await visit.getByRole('link',{name:'View Hospital'}).first().waitFor()
  assert.equal(await visit.locator('[list=hospital-locations]').inputValue(),'Noida')
  await visit.getByRole('link',{name:'Patient dashboard'}).click()
  const query=finder.getByLabel('City or hospital name')
  assert.equal(await query.inputValue(),'Noida')
  await query.fill('Willowbrook')
  await finder.getByRole('button',{name:'Search',exact:true}).click()
  await visit.locator('a[href="/search/hospitals/'+id+'"]').click()
  console.log('PASS dashboard location shortcut, partial hospital search and approved hospital details')
  await visit.getByText(/No active doctors yet/).waitFor()
  await shot('no-doctors',visit)
  stage='doctor association and booking'
  const path='/doctor-applications'
  const name='Dr Synthetic Provider',department='General Medicine'
  await api(path,null,201,{...account(4),name,email:mail(4)})
  const applicant=await verify(4,'DOCTOR')
  const doctorUser=(await login(4)).user.id
  await api('/doctors',owner,403,{hospitalId:id,userId:doctorUser,medicalLicenseNo:'LIC'+run,
    fullName:name,specialization:department,department,qualification:'MBBS'})
  const submission=new FormData()
  const week=Array.from({length:7},(_,i)=>({day:i+1,hours:{start:'09:00',end:'16:00',minutes:30,breaks:[]}}))
  submission.set('details',new Blob([JSON.stringify({registration:'LIC'+run,authority:'Synthetic Council',
    specialization:department,year:2015,qualification:'MBBS',experience:5,biography:'General physician',
    languages:'Hindi',conditions:'Fever',services:'Consultation',site:{hospitalId:id,department,fee:450,
    schedule:{week,revision:0,dates:[],types:['REGULAR_OPD']}}})],{type:'application/json'}))
  for(const kind of ['registration','degree'])submission.set(kind,new Blob([png],{type:'image/png'}),'test.png')
  await api(path+'/mine?revision=0',applicant,200,submission,'PUT')
  const doctor=(await api(path+'/mine',applicant)).sites[0]
  const reason='Synthetic doctor approval'
  await api(path+'/hospitals/'+id+'/'+doctor.id,owner,200,{status:'ACTIVE',revision:0,reason,fee:450,department},'PUT')
  for(const [revision,status] of [[1,'UNDER_REVIEW'],[2,'APPROVED']])
    await api(path+'/'+doctorUser+'/decision',admin,200,{status,revision,reason})
  const listing=await api('/search/doctors?hospitalId='+id,patient)
  assert.equal(listing.content[0].id,doctor.id)
  await visit.reload()
  await visit.getByText('Dr Synthetic Provider').first().waitFor()
  await shot('discovery',visit)
  await visit.getByText('View Profile',{exact:true}).first().click()
  await visit.getByText('Book Appointment',{exact:true}).first().waitFor()
  const day=new Date(Date.now()+86400000+19800000).toISOString().slice(0,10)
  const slots=await api('/appointments/availability?hospitalId='+id+'&doctorId='+doctor.id+'&date='+day,patient)
  assert.ok(slots.length>1)
  const booking={patientId,hospitalId:id,doctorId:doctor.id,appointmentDate:day,slotTime:slots[0]}
  await visit.getByRole('button',{name:'Book Appointment',exact:true}).click()
  await visit.locator('#visit-date').fill(day)
  await visit.locator('fieldset button[aria-pressed]').first().click()
  const created=visit.waitForResponse(r=>r.url().endsWith('/v1/appointments')&&r.request().method()==='POST')
  await visit.getByRole('button',{name:'Confirm Appointment'}).click()
  const result=await created
  assert.equal(result.status(),201)
  const appt=await result.json()
  await visit.waitForURL('**/dashboard/patient')
  assert.equal(appt.hospitalId,id)
  await visit.locator('#my-appointments').getByText(/Willowbrook/).first().waitFor()
  await visit.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  await shot('booked',visit)
  const card=visit.locator('#visit-'+appt.id)
  const expand=()=>card.getByRole('button',{name:'View Queue Tracking'}).click()
  await card.getByText('Token · '+appt.queueToken,{exact:true}).waitFor()
  await expand()
  await card.getByText('Travel time · Add minutes').click()
  await card.getByRole('button',{name:'30 min',exact:true}).click()
  await card.getByRole('button',{name:'Save',exact:true}).click()
  await card.getByText('Travel time · 30 min').waitFor()
  await visit.reload()
  await expand()
  await card.getByText('Travel time · 30 min').waitFor()
  await card.getByRole('button',{name:'Hide Queue Tracking'}).click()
  console.log('PASS confirmed future appointment, tracking controls and travel persistence across reload')
  stage='suspension and reactivation'
  await decide(id,'SUSPENDED',7,200,'Temporary operational pause')
  assert.ok(!(await search('q=Willowbrook')).content.some(h=>h.id===id))
  assert.ok(!(await options()).some(h=>h.id===id))
  assert.equal((await api('/search/doctors?hospitalId='+id,patient)).content.length,0)
  await api('/appointments',patient,400,{...booking,slotTime:slots[1]})
  await api('/appointments/'+appt.id,owner,403)
  assert.equal((await api('/appointments/'+appt.id,patient)).status,appt.status)
  assert.equal((await details(id)).visits[0].id,appt.id)
  await decide(id,'APPROVED',8,200,'Reactivated after local review')
  const restored=await api(route+'/mine',(await login(1)).accessToken)
  assert.equal(restored.notices.length,8)
  assert.equal(restored.status,'APPROVED')
  assert.ok((await search('q=Willowbrook')).content.some(h=>h.id===id))
  assert.ok(Number(sql("select count(*) from audit_logs where target_record_id="+id+" and actor_user_id="+users[2]))>=7)
  await decide(id,'SUSPENDED',9)
  const cancel=route+'/'+id+'/visits/'+appt.id+'/cancel'
  await api(cancel,owner,403,{revision:10,reason:'Unauthorized'})
  await api(cancel,admin,200,{revision:10,reason:'Synthetic patient agreed'})
  assert.equal((await api('/appointments/'+appt.id,patient)).status,'CANCELLED')
  await api(cancel,admin,400,{revision:10,reason:'Already closed'})
  await decide(id,'APPROVED',10)
  for(let attempt=0;attempt<45;attempt++){
    const check=await fetch(base+route,{method:'POST',body:new FormData()})
    if(check.status===429)break
    assert.equal(check.status,400)
    assert.ok(attempt<44,'registration rate limit')
  }
  console.log('Search, doctor profile, booking, suspension, preservation, reactivation, notifications and audits passed')
}
main().catch(e=>{console.error(stage,e.message.slice(0,210));process.exitCode=1}).finally(async()=>{
  if(browser)await browser.close()
  await server?.close()
})
