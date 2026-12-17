const {api,request,checks,login,patient,future,save,origin,assert}=require('./qa.cjs')
const {sql,seed,compose}=require('./manage.cjs')
async function check(){
  compose('restart','frontend')
  compose('up','-d','--wait','--wait-timeout','180')
  const inventory=()=>sql("select string_agg(concat_ws('/',h.id,d.id,s.id),',' order by d.id,s.id) from hospitals h join doctors d on h.id=d.hospital_id join hospital_services s on s.hospital_id=h.id and d.department=s.department")
  const before=inventory()
  seed()
  assert.equal(inventory(),before)
  assert.equal(before.split(',').length,15)
  assert.equal(sql("select rolsuper or rolcreatedb or rolcreaterole from pg_roles where rolname='beta_app'"),'f')
  const root=await fetch(origin)
  assert.ok(root.headers.get('content-security-policy').includes("frame-ancestors 'none'"))
  assert.equal(root.headers.get('x-content-type-options'),'nosniff')
  assert.equal((await fetch(origin+'/actuator/health')).status,404)
  await api('users',null,{},404)
  await api('health-records',null,{},404)
  await api('auth/login',null,{padding:'x'.repeat(17000)},413)
  await api('auth/login',null,{},403,'POST',{Origin:'https://untrusted.invalid'})
  const f='beta/feedback'
  await api(f,null,null,401)
  console.log('Gateway controls passed')
  const a=await patient(), b=await patient()
  const x=(await import('../frontend/src/beta/config.js')).demoIdentity()
  for(const role of ['SYSTEM_ADMIN','HOSPITAL_ADMIN','DOCTOR'])await api('auth/register',null,{...x,role},400)
  await api('auth/register',null,{...x,email:'invalid@example.test'},400)
  await api('auth/register',null,{},429)
  const claims=JSON.parse(Buffer.from(a.token.split('.')[1],'base64url'))
  assert.equal(claims.exp-claims.iat,1800)
  assert.equal(sql("select count(*) from users where password_hash !~ '^[$]2[aby][$]1[0-9][$]'"),'0')
  await api('patients/'+b.id,a.token,null,403)
  await api('users?role=SYSTEM_ADMIN',a.token,null,403)
  await api('ai-triage/assess',a.token,{patientId:a.id,symptoms:'unscripted'},400)
  const admin=await login(0),manager=await login(1),doctor=await login(6)
  const sites=(await api('hospitals/search?name=Demo&size=20',a.token)).content
  assert.equal(sites.length,5)
  const date=future(42)
  let slots=0
  for(const h of sites){
    const docs=await api('doctors/hospital/'+h.id+'/available',a.token)
    assert.equal(docs.length,3)
    for(const d of docs){
      const times=await api('appointments/availability?hospitalId='+h.id+'&doctorId='+d.id+'&date='+date,a.token)
      assert.equal(times.length,16)
      slots+=times.length
    }
  }
  console.log('Access and availability passed',slots)
  const sample={alias:'Demo',category:'UI_UX',description:"Button doesn't fit",overall:5,design:4,usability:3,performance:2,mobile:1}
  const initial=await api(f,admin)
  const pair=await Promise.all([request(f,a.token,sample),request(f,a.token,sample)])
  assert.deepEqual(pair.map(r=>r.status).sort(),[201,409])
  const {id}=await pair.find(r=>r.ok).json()
  assert.ok(Number.isSafeInteger(id))
  const path=f+'/'+id,change={status:'RESOLVED'}
  for(const token of [a.token,b.token,manager,doctor]){
    await api(f,token,null,403)
    await api(path,token,change,403,'PATCH')
  }
  const inbox=await api(f,admin)
  assert.equal(inbox.total,initial.total+1)
  assert.equal(inbox.openBugs,initial.openBugs+1)
  assert.equal(inbox.categories.UI_UX,(initial.categories.UI_UX||0)+1)
  assert.ok(!('authorId' in inbox.items[0])&&inbox.items[0].description===sample.description)
  for(const key of ['overall','design','usability','performance','mobile'])
    assert.ok(Math.abs(inbox.averages[key]-(initial.averages[key]*initial.total+sample[key])/inbox.total)<1e-6)
  await api(path,admin,{status:'INVALID'},400,'PATCH')
  for(const status of ['UNDER_REVIEW','IN_PROGRESS','CLOSED','NEW','RESOLVED'])await api(path,admin,{status},204,'PATCH')
  assert.equal((await api(f,admin)).resolved,initial.resolved+1)
  for(let n=1;n<=4;n++)await api(f,a.token,{...sample,overall:n},201)
  await api(f,a.token,{...sample,category:'OTHER'},429)
  for(const invalid of [{overall:0},{design:6},{mobile:null},{description:'<b>markup</b>'}])await api(f,b.token,{...sample,...invalid},400)
  await api(f,b.token,sample,429)
  for(let i=0;i<12;i++){
    const r=await request('auth/login',null,{})
    if(r.status===429){checks.push('login burst 429');break}
    assert.equal(r.status,400)
  }
  assert.equal(checks.at(-1),'login burst 429')
  sql("update beta_feedback set created_at=now()-interval '31 days' where id="+id)
  assert.equal((await api(f,admin)).total,initial.total+4)
  await api(path,admin,change,404,'PATCH')
  compose('restart','backend','frontend')
  compose('up','-d','--wait','--wait-timeout','180')
  assert.equal(sql('select count(*) from beta_feedback where id='+id),'0')
  // Drop pooled sockets to the previous Nginx process after the deliberate restart.
  try{await api('auth/me',a.token)}catch(e){
    if(!['ECONNRESET','UND_ERR_SOCKET'].includes(e.cause?.code))throw e
    await api('auth/me',a.token)
  }
  save('checks',{date,slots,seedStable:true,bcrypt:true,jwtSeconds:1800,duplicate:[201,409],expiredPurged:true,checks})
  console.log('Gateway, seed, JWT, feedback, limits and retention passed',checks.length)
}
check().catch(e=>{console.error(checks.slice(-4),e.cause?.code,e.message.slice(0,140),e.stack.split('\n').filter(l=>l.includes('.cjs:')).slice(0,2));process.exitCode=1})
