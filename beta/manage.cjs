const fs = require('node:fs')
const assert = require('node:assert/strict')
const {randomBytes} = require('node:crypto')
const {execFileSync} = require('node:child_process')
process.chdir(require('node:path').resolve(__dirname,'..'))
const qa = process.argv.includes('--qa')
const accountsMode=process.argv.includes('--accounts')
const mailpit=accountsMode && process.argv.includes('--mailpit')
const inboxPort=qa?18116:18115
const round=process.argv.find(a=>a.startsWith('--round='))
if(round)assert.ok(!qa && /^--round=[a-z][a-z0-9]{2,15}$/.test(round),'Use a short lowercase round name outside QA')
const suffix=qa?'-qa':round?'-round-'+round.slice(8):''
assert.ok(!accountsMode||!round)
const project = (accountsMode?'madeasi-v11':'madeasi-beta1')+suffix
const port = accountsMode?(qa?18114:18113):(qa?18112:18111)
const origin = 'http://127.0.0.1:'+port
const file = accountsMode?'.beta-private/'+project+'.env':'.env.beta'+suffix
const staff = '.beta-private/'+project+'.json'
const random = () => randomBytes(36).toString('hex')
const service = name=>project+'-'+name+'-1'
const pg = service('postgres')
const env = {...process.env,DOCKER_CONTEXT:'desktop-linux'}
for(const key of Object.keys(env)) if(/^(BETA_|COMPOSE_|DOCKER_HOST|DB_|JWT_|POSTGRES_)/i.test(key)) delete env[key]
function docker(args,input,extra={}){
  try {
    return execFileSync('docker',['--context','desktop-linux',...args],{
      input,encoding:'utf8',env:{...env,...extra},stdio:'pipe',timeout:600000,maxBuffer:40*1024*1024
    }).trim()
  } catch(e) {
    const safe=(String(e.stdout)+'\n'+String(e.stderr)).split('\n').filter(x=>/Tests run:|BUILD FAILURE|^\[ERROR\] .*\.java:\[|^failed to solve|unhealthy|^ERROR:  (Wrong seed|Unexpected staff)|^Error response from daemon:|^service .*failed/.test(x))
    console.error('Failed',args[0],e.status,[...safe.filter(x=>/Failures: [1-9]|Errors: [1-9]/.test(x)).slice(0,5),...safe.slice(-6)].map(x=>x.slice(0,160)))
    throw Error('Docker operation failed. Check health and prerequisites.')
  }
}
const compose=(...args)=>docker(['compose','-p',project,'--env-file',file,'-f','docker-compose.beta.yml',
  ...(accountsMode?['-f','docker-compose.accounts.yml']:[]),...(mailpit?['--profile','mailpit']:[]),...args],undefined,
  {BETA_PORT:String(port),INBOX_PORT:String(inboxPort),LOCAL_EMAIL_PROVIDER:mailpit?'smtp':'mock'})
function guard(){
  const data=JSON.parse(docker(['inspect',pg]))[0]
  assert.ok(data.Config.Labels['com.docker.compose.project']===project &&
    data.Config.Env.includes('POSTGRES_DB=madeasi_beta') && data.Config.Env.includes('POSTGRES_USER=beta_init') &&
    data.Mounts.some(m=>m.Name===project+'_records'&&m.Destination==='/var/lib/postgresql/data'))
}
function sql(input,db='madeasi_beta'){
  guard()
  assert.ok(db==='madeasi_beta'||(qa&&/^reg_[a-f0-9]{12}$/.test(db)))
  return docker(['exec','-i',pg,'psql','-X','-w','-U','beta_init','-d',db,'-v','ON_ERROR_STOP=1','-qAt'],input+'\n')
}
function init(){
  assert.ok(!fs.existsSync(file)&&!fs.existsSync(staff),'Existing beta settings must be preserved')
  assert.equal(docker(['volume','ls','-q','--filter','name=^'+project+'_records$']),'','Existing beta volume requires its original keys')
  fs.mkdirSync('.beta-private',{recursive:true,mode:0o700})
  const accounts=Array.from({length:21},(_,n)=>({email:(n===0?'admin':n<=5?'hospital'+n:'doctor'+(n-5))+'@beta.example.test',
    password:randomBytes(18).toString('hex'), role:n===0?'SYSTEM_ADMIN':n<=5?'HOSPITAL_ADMIN':'DOCTOR'}))
  fs.writeFileSync(staff,JSON.stringify(accounts,null,2),{flag:'wx',mode:0o600})
  fs.writeFileSync(file,'BETA_INIT_PASSWORD='+random()+'\nBETA_DB_PASSWORD='+random()+'\nBETA_JWT_SECRET='+random()+'\nBETA_ORIGIN='+origin+'\n',{flag:'wx',mode:0o600})
  console.log('Local keys generated. Keep',file,'and',staff,'private.')
}
function seed(){
  const accounts=JSON.parse(fs.readFileSync(staff))
  const rows=accounts.map(({email,password,role},i)=>{
    assert.ok(/^[a-z0-9]+@beta\.example\.test$/.test(email)&&/^[a-f0-9]{36}$/.test(password)&&['DOCTOR','HOSPITAL_ADMIN','SYSTEM_ADMIN'].includes(role))
    return [i,email,password,role].join('\t')
  })
  sql(fs.readFileSync('beta/seed.sql','utf8').replace('-- INSERT_PRIVATE_ROWS',rows.join('\n')))
  const counts=sql("select (select count(*) from hospitals where is_verified),(select count(*) from doctors),(select count(*) from hospital_services),(select count(*) from users where role<>'PATIENT')")
  assert.equal(counts,'5|15|15|21')
  console.log('Verified seed: hospitals, doctors, services, staff',counts)
}
function main(action){
  assert.ok(process.argv.slice(3).every(arg=>arg==='--qa'||arg==='--accounts'||(mailpit&&arg==='--mailpit')||arg===round),'Unexpected beta argument')
  switch(action){
    case 'init': return init()
    case 'up':
      compose('config','--quiet')
      if(accountsMode){
        compose('up','-d','--build','--wait','postgres',...(mailpit?['mailpit']:[]))
        if(!mailpit)compose('--profile','mailpit','stop','mailpit')
        sql(fs.readFileSync('database/migrations/05_account_recovery.sql','utf8'))
        sql(fs.readFileSync('database/migrations/06_email_verification.sql','utf8'))
        compose('build','backend','ai-service','frontend')
      }
      compose('up','-d',accountsMode?'--no-build':'--build','--wait','--wait-timeout','180')
      if(!accountsMode||sql("select count(*) from users where role<>'PATIENT'")==='0')seed()
      console.log(accountsMode?(mailpit?'V1.1 local inbox on '+inboxPort:'V1.1 mock email'):'V1.0.0-beta.1',origin)
      break
    case 'seed': return seed()
    case 'status': return console.log(compose('ps'))
    case 'stop': return compose(...(accountsMode&&!mailpit?['--profile','mailpit']:[]),'stop')
    default: throw Error('Use init, up, seed, status or stop, optionally with --qa')
  }
}
if(require.main===module)main(process.argv[2])
module.exports={qa,project,port,origin,staff,file,service,pg,docker,compose,sql,seed,guard,inboxPort,accountsMode}
