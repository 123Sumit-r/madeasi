const {qa,project,origin,pg,sql,service,docker,compose,seed,guard,file,staff}=require('./manage.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
assert.ok(!qa && project==='madeasi-beta1')
const release=()=>crypto.createHash('sha256').update(fs.readFileSync('release/MADEASI-V1.0.0-local.zip')).digest('hex')
const volumes=()=>docker(['volume','ls','-q']).split(/\r?\n/).sort()
async function inspect(){
  guard()
  const services={}
  for(const s of ['backend','postgres','frontend','ai-service']){
    const container=JSON.parse(docker(['inspect',service(s)]))[0]
    const {Image,State,HostConfig,NetworkSettings}=container
    assert.equal(State.Health.Status,'healthy')
    assert.ok(!HostConfig.Privileged)
    const ports=HostConfig.PortBindings||{}
    assert.deepEqual(ports,s==='frontend'?{'8081/tcp':[{HostIp:'127.0.0.1',HostPort:'18111'}]}:{})
    const networks=Object.keys(NetworkSettings.Networks).sort()
    assert.deepEqual(networks,(s==='frontend'?['_edge','_private']:['_private']).map(x=>project+x))
    const qaId=docker(['inspect','-f','{{.Image}}','madeasi-beta1-qa-'+s+'-1'])
    const runtime=id=>{
      const {RootFS,Config}=JSON.parse(docker(['image','inspect',id]))[0]
      return {layers:RootFS.Layers,user:Config.User,env:Config.Env,entry:Config.Entrypoint,cmd:Config.Cmd}
    }
    if(s==='postgres'){
      const binaries=name=>docker(['exec',name,'sha256sum','/usr/local/bin/postgres','/usr/local/bin/docker-entrypoint.sh'])
      assert.equal(binaries(pg),binaries('madeasi-beta1-qa-postgres-1'))
    }else assert.ok(JSON.stringify(runtime(Image))===JSON.stringify(runtime(qaId)),'Runtime mismatch for '+s)
    const logs=docker(['logs',service(s)])
    const keys=[...fs.readFileSync(file,'utf8').split(/\r?\n/).slice(0,3).map(l=>l.split('=')[1]),...JSON.parse(fs.readFileSync(staff)).map(u=>u.password)]
    assert.ok(!keys.some(k=>logs.includes(k))&&!/eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(logs))
    services[s]={image:Image,qaImage:qaId,healthy:true,ports,networks}
  }
  const counts=sql("select (select count(*) from hospitals),(select count(*) from doctors),(select count(*) from hospital_services),(select count(*) from patients),(select count(*) from beta_feedback)")
  assert.equal(counts,'5|15|15|0|0')
  // Always use a fresh connection when proving availability across a full shutdown.
  const status=path=>new Promise((resolve,reject)=>{
    require('node:http').get(origin+path,{agent:false,signal:AbortSignal.timeout(8000)},res=>{
      res.resume()
      resolve(res.statusCode)
    }).on('error',reject)
  })
  assert.equal(await status('/'),200)
  assert.equal(await status('/api/v1/beta/feedback'),401)
  assert.equal(await status('/actuator/health'),404)
  assert.equal(docker(['network','inspect','-f','{{.Internal}}',project+'_private']),'true')
  return {services,counts,root:200,inbox:401,actuator:404,privateNetwork:true,volume:project+'_records'}
}
async function verify(){
  const before=volumes()
  const sha=release()
  assert.equal(sha,'449631567f339f194c0d17fbd0b8cfb7fd00d659ad4f875643358b3ac126486d')
  const first=await inspect()
  compose('stop')
  assert.equal(compose('ps','-q'),'')
  assert.deepEqual(before,volumes())
  compose('up','-d','--wait','--wait-timeout','180')
  seed()
  const after=await inspect()
  assert.deepEqual(after,first)
  assert.equal(release(),sha)
  fs.writeFileSync('docs/day-11/install.json',JSON.stringify({at:new Date(),origin,releaseSHA256:sha,
    restartVerified:true,volumeCountUnchanged:before.length,qaAppLayersAndCommandMatch:true,qaPostgresBinaryAndEntrypointMatch:true,...after},null,2)+'\n')
  console.log('Operational beta restart verified',origin,pg)
}
verify().catch(e=>{console.error(e.message.slice(0,170),e.stack.split('\n').filter(l=>l.includes('verify-install.cjs:')).slice(0,2));process.exitCode=1})
