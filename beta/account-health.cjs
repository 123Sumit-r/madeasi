const {accountsMode,qa,project,origin,inboxPort,service,docker,compose,sql,file,staff}=require('./manage.cjs')
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto')
assert.ok(accountsMode)
const day=process.argv.includes('--day12')?12:13
const counts=()=>sql("select (select count(*) from users),(select count(*) from hospitals),(select count(*) from doctors),(select count(*) from hospital_services),(select count(*) from appointments),(select count(*) from beta_feedback)")
const before=counts()
const volumes=()=>docker(['volume','ls','-q']).split(/\r?\n/).sort()
const initial=volumes()
const restart=process.argv.includes('--restart')
const backendEnv=JSON.parse(docker(['inspect',service('backend')]))[0].Config.Env
const provider=['resend','mock','smtp'].find(name=>backendEnv.includes('EMAIL_PROVIDER='+name))
assert.ok(provider)
const inbox=provider==='smtp'
if(restart){
  assert.ok(provider!=='resend','Restart would end the supervised session')
  assert.equal(inbox,process.argv.includes('--mailpit'),'Match the current Mailpit profile')
}
if(restart){
  compose('stop')
  assert.equal(compose('ps','-q'),'')
  assert.deepEqual(initial,volumes())
  compose('up','-d','--wait','--wait-timeout','180')
  assert.equal(counts(),before)
}
async function health(){
  const images={}
  for(const name of ['frontend','postgres','backend','ai-service',...(inbox?['mailpit']:[])]){
    const c=JSON.parse(docker(['inspect',service(name)]))[0]
    const {HostConfig,State,Image}=c
    assert.equal(State.Health.Status,'healthy')
    assert.equal(HostConfig.Privileged,false)
    const bindings=HostConfig.PortBindings||{}
    const port=name==='frontend'?['8081/tcp',new URL(origin).port]:name==='mailpit'?['8025/tcp',String(inboxPort)]:null
    assert.deepEqual(bindings,port?{[port[0]]:[{HostIp:'127.0.0.1',HostPort:port[1]}]}:{})
    images[name]={id:Image,status:State.Health.Status,user:c.Config.User,bindings}
  }
  const release=crypto.createHash('sha256').update(fs.readFileSync('release/MADEASI-V1.0.0-local.zip')).digest('hex')
  assert.equal(release,'449631567f339f194c0d17fbd0b8cfb7fd00d659ad4f875643358b3ac126486d')
  assert.equal((await fetch(origin)).status,200)
  if(inbox)assert.equal((await fetch('http://127.0.0.1:'+inboxPort+'/api/v1/messages')).status,200)
  else assert.equal(docker(['ps','--filter','name=^/'+service('mailpit')+'$','-q']),'')
  const report={at:new Date(),project,origin,provider,inboxPort:inbox?inboxPort:null,images,release,restart,volumeCount:initial.length,
    countsUsersHospitalsDoctorsServicesAppointmentsFeedback:before}
  const dir=process.argv.includes('--email-check')?'docs/email-integration':'docs/day-'+day
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(dir+'/'+(qa?'qa-':'')+(inbox?'':provider+'-')+'health.json',JSON.stringify(report,null,2)+'\n')
  console.log(project,provider,Object.keys(images).length,'healthy, counts',before,'restart',restart)
}
health().catch(()=>{console.error('Health check failed');process.exitCode=1})
