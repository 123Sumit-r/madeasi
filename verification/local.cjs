// Run from the repository root on Docker Desktop. Never print raw process output on failure.
const fs=require('node:fs'), assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {randomBytes}=require('node:crypto')
const project=process.env.E2E_PROJECT
const match=/^mqday(9|10)-([a-f0-9]{8,16})$/.exec(project)
assert.ok(match,'Expected an isolated Day 9 or Day 10 project')
const [,day,id]=match
const db='mq_d'+day+'_ui_'+id, reg='mq_d'+day+'_reg_'+id, restored='mq_d'+day+'_restore_'+id
const stage='.verification-logs/clean-'+(day==='9'?project:id)
assert.equal(db,process.env.E2E_DB)
const pg=project+'-postgres-1', backend=project+'-backend-1'
const names=[pg,project+'-ai-service-1',backend,project+'-frontend-1']
const env={...process.env,DOCKER_CONTEXT:'desktop-linux',COMPOSE_PROJECT_NAME:project,
  POSTGRES_DB:db,POSTGRES_USER:'mq_init', DB_USERNAME:'mq_runtime',DB_URL:'jdbc:postgresql://postgres:5432/'+db,
  JWT_EXPIRATION_MS:'86400000',VITE_API_BASE_URL:'/api',AI_SERVICE_URL:'http://ai-service:8000',
  APP_CORS_ALLOWED_ORIGINS:'http://127.0.0.1:5173,http://localhost:5173'}
for(const k of ['POSTGRES_PASSWORD','DB_PASSWORD','JWT_SECRET']) env[k]=randomBytes(40).toString('base64')
function docker(args,input,extra={}){
  try {return execFileSync('docker',['--context','desktop-linux',...args],{input,encoding:'utf8',env:{...env,...extra},
    stdio:'pipe',maxBuffer:32*1024*1024,timeout:360000}).trim()}
  catch(e){
    const msg=(e.stdout+'\n'+e.stderr).split('\n').filter(x=>/Tests run:|BUILD FAILURE|^\[ERROR\] [\w.]+Test\.|^ERROR:|^failed to solve|^container .*unhealthy|^Error response from daemon/.test(x))
    console.error('Docker step failed',args[0],e.status,msg.filter(s=>!s.startsWith('[INFO] Tests run:')).slice(-6).map(s=>s.slice(0,180)))
    throw new Error('Docker operation failed')
  }
}
function sql(statement,database=db){
  assert.ok([db,reg,restored].includes(database))
  return docker(['exec','-i',pg,'psql','-X','-w','-U','mq_init','-d',database,'-v','ON_ERROR_STOP=1','-qAt'],statement+'\n')
}
function attach(){
  const containers=JSON.parse(docker(['inspect',...names]))
  for(const c of containers)assert.equal(c.Config.Labels['com.docker.compose.project'],project)
  assert.ok(containers[0].Mounts.some(m=>m.Name===project+'_postgres_data'))
  assert.ok(containers[2].Config.Env.includes('DB_URL='+env.DB_URL))
  for(const c of containers)for(const entry of c.Config.Env){
    const i=entry.indexOf('='),key=entry.slice(0,i)
    if(['DB_PASSWORD','POSTGRES_PASSWORD','JWT_SECRET'].includes(key))env[key]=entry.slice(i+1)
  }
  assert.equal(sql('select current_database()'),db)
}
const compose=(...args)=>docker(['compose','-p',project,'-f','docker-compose.yml',...args])
function timed(label,fn){
  const t=Date.now(),out=fn()
  console.log(label,Date.now()-t,'ms')
  return out
}
function regress(){
  const result=timed('Maven',()=>docker(['run','--rm','--network',project+'_default','-e','DB_URL','-e','DB_USERNAME','-e','DB_PASSWORD','-e','JWT_SECRET','-e','AI_SERVICE_URL',project+'-tests','mvn','-B','test'],undefined,{DB_URL:'jdbc:postgresql://postgres:5432/'+reg}))
  const summary=result.split('\n').filter(x=>/Tests run:|BUILD SUCCESS|Total time:|SQLState: 23505/.test(x))
  console.log(summary.slice(-3))
  const reports=day==='9'?stage:'docs/day-10/'+project
  fs.mkdirSync(reports,{recursive:true})
  fs.writeFileSync(reports+'/maven.txt',summary.join('\n')+'\n')
  const total=summary.join('\n').match(/^\[INFO\] Tests run: (\d+), Failures: 0, Errors: 0, Skipped: 0\s*$/m)
  assert.ok(total && Number(total[1])>=103,'Review the backend regression baseline before continuing')
}
function verifyCleanup(){
  attach()
  for(const database of [db,reg]){
    const tables=sql("select quote_ident(tablename) from pg_tables where schemaname='public' order by 1",database).split(/\r?\n/)
    assert.equal(tables.length,14,'Unexpected application schema in '+database)
    const counts=sql(tables.map(table=>'select count(*) from public.'+table+';').join('\n'),database).split(/\r?\n/)
    assert.equal(counts.length,tables.length)
    for(const [i,count] of counts.entries()){
      assert.equal(count,'0','Rows remain in '+database+'.'+tables[i])
    }
    console.log(database, tables.length, 'tables empty')
  }
}
if(require.main===module){
  if(['install','stage'].includes(process.argv[2])){
    for(const kind of ['volume','network'])assert.equal(docker([kind,'ls','-q','--filter','name='+project]),'')
    assert.equal(compose('ps','-aq'),'')
    assert.ok(!require('child_process').execFileSync('netstat',['-ano','-p','tcp'],{encoding:'utf8'}).match(/:(5173|8080)\s+.*LISTENING/))
    compose('config','--quiet')
    fs.mkdirSync(stage,{recursive:true})
    for(const path of ['docker-compose.yml','.env.example','database/schema','database/migrations','database/docker','backend/src','backend/pom.xml','ai-service/requirements.txt','ai-service/constraints-linux.txt','ai-service/app','frontend/src','frontend/public','frontend/package.json','frontend/package-lock.json','frontend/nginx.conf','frontend/index.html','frontend/vite.config.js',...['frontend','backend','ai-service'].flatMap(d=>[d+'/Dockerfile',d+'/.dockerignore'])])
      fs.cpSync(path,stage+'/'+path,{recursive:true,filter:f=>!f.includes('__pycache__')})
    const root=process.cwd()
    process.chdir(stage)
    timed('Build',()=>compose('build'))
    console.log('Images ready')
    timed('Test image',()=>docker(['build','--target','build','-q','-t',project+'-tests','backend']))
    if(process.argv[2]==='stage')process.exit(0)
    timed('PostgreSQL',()=>compose('up','-d','--wait','postgres'))
    docker(['exec',pg,'createdb','-U','mq_init','-T',db,reg])
    process.chdir(root)
    regress()
  }else if(process.argv[2]==='regress'){
    docker(['build','--target','build','-q','-t',project+'-tests','backend'])
    // Retain the bootstrap settings of the isolated project between verification steps.
    const container=JSON.parse(docker(['inspect',pg]))[0]
    assert.ok(container.Config.Env.includes('POSTGRES_DB='+db))
    env.DB_PASSWORD=container.Config.Env.find(x=>x.startsWith('DB_PASSWORD=')).slice(12)
    regress()
  }else if(process.argv[2]==='start'){
    const c=JSON.parse(docker(['inspect',pg]))[0]
    assert.ok(c.Config.Env.includes('POSTGRES_DB='+db))
    for(const k of ['POSTGRES_PASSWORD','DB_PASSWORD'])env[k]=c.Config.Env.find(x=>x.startsWith(k+'=')).slice(k.length+1)
    process.chdir(stage)
    timed('Compose',()=>compose('up','-d','--no-build','--wait','--wait-timeout','150'))
    attach()
    console.log(compose('ps'))
  }else if(process.argv[2]==='verify-clean'){
    verifyCleanup()
  }else{
    throw new Error('Expected install, stage, regress, start or verify-clean')
  }
}
module.exports={project,id,db,reg,restored,pg,backend,names,env,docker,sql,attach,compose,timed}

