// Test only on an isolated Compose project. The custom-format archive stays in container shared memory.
const assert=require('node:assert/strict')
const {setTimeout:sleep}=require('node:timers/promises')
require('./fixtures.cjs')(async({docker,env,sql,pg,db,restored,project,backend,names,timed,check,email,password,queue})=>{
  const archive='/dev/shm/'+restored+'.dump'
  const exec=(...args)=>docker(['exec',pg,...args])
  const tables=sql("select tablename from pg_tables where schemaname='public' order by 1").split(/\s+/)
  assert.equal(tables.length,14)
  const rows=database=>sql(tables.map(t=>"select '"+t+"', count(*), md5(coalesce(string_agg(row_to_json(r)::text,',' order by id),'')) from "+t+" r;").join('\n'),database)
  const schema=database=>sql(`select table_name,column_name,ordinal_position,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' order by 1,3;
    select indexdef from pg_indexes where schemaname='public' order by 1;
    select conrelid::regclass::text,conname,pg_get_constraintdef(oid),convalidated from pg_constraint where connamespace='public'::regnamespace order by 1,2;
    select sequencename,last_value from pg_sequences where schemaname='public' order by 1;`,database)
  const before=rows(db),ddl=schema(db)
  assert.ok(ddl.includes('uq_active_doctor_appointment_slot'))
  assert.ok(!exec('psql','-X','-U','mq_init','-d',db,'-Atc',"select datname from pg_database where datname='"+restored+"'"))
  timed('dump',()=>exec('pg_dump','-U','mq_init','-Fc','-f',archive,db))
  const digest=()=>exec('sha256sum',archive).split(' ')[0]
  const hash=digest()
  assert.ok(exec('pg_restore','--list',archive).includes('TABLE DATA public appointments'))
  console.log('Archive bytes',exec('stat','-c','%s',archive),'SHA256',hash)
  exec('createdb','-U','mq_init','-T','template0',restored)
  timed('restore',()=>exec('pg_restore','-U','mq_init','-d',restored,'--exit-on-error','--single-transaction',archive))
  assert.ok(hash===digest() && rows(restored)===before && ddl===schema(restored),'Restored snapshot differs')
  assert.equal(sql("select count(*) from pg_constraint where connamespace='public'::regnamespace and contype='f' and convalidated",restored),'33')
  console.log('Identical rows and schema, 33 validated FKs',before.split(/\r?\n/).map(s=>s.split('|').slice(0,2).join('=')).join(' '))
  const current=docker(['inspect','-f','{{.Image}}',backend])
  const prior=process.env.ROLLBACK_IMAGE
  assert.match(prior,/^sha256:[a-f0-9]{64}$/)
  assert.notEqual(current,prior)
  // Shadow instance on the private project network with no published port.
  const name=project+'-restore-check'
  const probe=`import json,sys,urllib.request as u,urllib.error
payload=json.load(sys.stdin)
def call(path,data=None,token=None):
    req=u.Request('http://'+payload['name']+':8080'+path,data=json.dumps(data).encode() if data else None,headers={'Content-Type':'application/json'})
    if token: req.add_header('Authorization','Bearer '+token)
    try:
        with u.urlopen(req,timeout=5) as r: return r.status,json.load(r)
    except urllib.error.HTTPError as ex: return ex.code,{}
status,health=call('/actuator/health')
assert status==200 and health['status']=='UP'
code,auth=call('/api/v1/auth/login',payload['login'])
assert code==200 and auth['user']['role']=='DOCTOR'
status,rows=call('/api/v1/'+payload['queue'],token=auth['accessToken'])
assert status==200 and len(rows)==1 and rows[0]['status']=='WAITING'
assert auth['expiresInMs']==payload['ttl']
if payload['ttl']==5000:
    import time
    time.sleep(6)
    assert call('/api/v1/auth/me',token=auth['accessToken'])[0]==401
print('UP, doctor login, queue and configured TTL verified')`
  for(const [label,image,ttl] of [['candidate',current,5000],['rollback',prior,86400000],['return',current,86400000]]){
    const t=Date.now()
    const vars={DB_URL:'jdbc:postgresql://postgres:5432/'+restored,DB_USERNAME:env.DB_USERNAME,DB_PASSWORD:env.DB_PASSWORD,
      AI_SERVICE_URL:env.AI_SERVICE_URL,JWT_EXPIRATION_MS:String(ttl),JWT_SECRET:require('node:crypto').randomBytes(48).toString('base64')}
    const cid=docker(['run','--rm','-d','--network',project+'_default','--name',name,
      ...Object.keys(vars).flatMap(k=>['-e',k]),image],undefined,vars)
    try{
      while(!docker(['logs',cid]).includes('Started MediQueueBackendApplication')){
        assert.ok(Date.now()-t<90000,'startup timeout');await sleep(1000)
      }
      const ready=Date.now()-t
      const result=docker(['exec','-i',names[1],'python','-c',probe],JSON.stringify({name,login:{identifier:email('doctor'),password},ttl,queue}))
      console.log(label,image,ready,'ms to startup',Date.now()-t,'ms through probes',result)
    }finally{docker(['stop',cid])}
  }
  await check()
  console.log('Original test application still serving')
})
