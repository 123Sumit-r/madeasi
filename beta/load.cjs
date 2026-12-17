const assert=require('node:assert/strict')
const {setTimeout:sleep}=require('node:timers/promises')
const fs=require('node:fs')
const exec=require('node:util').promisify(require('node:child_process').execFile)
const round=x=>+x.toFixed(2)
function stats(times){
  if(!times.length)return {n:0}
  times.sort((a,b)=>a-b)
  const q=p=>round(times[Math.ceil(p*times.length)-1])
  return {n:times.length,min:round(times[0]),median:q(.5),p95:q(.95),p99:q(.99),max:q(1),
    slow:times.filter(t=>t>=300).length}
}

const {api,patient:createPatient,login,origin,future}=require('./qa.cjs')
const {pg,service}=require('./manage.cjs')
const db='madeasi_beta', names=['frontend','backend','postgres','ai-service'].map(service)
const output='docs/day-11'
const runs=[[5,30],[10,30],[25,60]]
async function load(){
  const patient=await createPatient()
  const token=patient.token,user={user:{id:patient.userId}},doctor={accessToken:await login(6)}
  const site=(await api('hospitals/search?name=Juniper',token)).content[0]
  const doc=(await api('doctors/hospital/'+site.id+'/available',token)).find(d=>d.fullName.includes('Aster'))
  let date,slots
  for(let day=11;day<40;day++){
    date=future(day)
    slots=await api('appointments/availability?hospitalId='+site.id+'&doctorId='+doc.id+'&date='+date,token)
    if(slots.length===16)break
  }
  assert.equal(slots.length,16)
  for(const slotTime of slots)await api('appointments',token,{patientId:patient.id,hospitalId:site.id,doctorId:doc.id,
    appointmentDate:date,slotTime,appointmentType:'REGULAR_OPD',chiefComplaint:'Demo visit'},201)
  const queue='appointments/queue?hospitalId='+site.id+'&doctorId='+doc.id+'&date='+date
  async function cli(...args){return (await exec('docker',['--context','desktop-linux',...args],{timeout:16000})).stdout.trim()}
  async function sample(){
    const data=(await cli('stats','--no-stream','--format','{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}',...names)).split(/\r?\n/)
    const services=data.map(line=>{
      const [name,cpu,mem]=line.split('|')
      return {name,cpu:parseFloat(cpu),mib:round(parseFloat(mem)*(mem.split('/')[0].includes('GiB')?1024:mem.split('/')[0].includes('KiB')?1/1024:1))}
    })
    const sessions=await cli('exec',pg,'psql','-X','-U','beta_init','-d',db,'-Atc',
      "select count(*),count(*) filter(where state='active'),count(*) filter(where wait_event_type='Lock') from pg_stat_activity where usename='beta_app'")
    const [connections,active,locks]=sessions.split('|').map(Number)
    const health=(await cli('inspect','-f','{{.State.Health.Status}}',...names)).split(/\s+/)
    const row={at:new Date().toISOString(),services,cpu:round(services.reduce((n,x)=>n+x.cpu,0)),
      mib:round(services.reduce((n,x)=>n+x.mib,0)),connections,active,locks,healthy:health.filter(h=>h==='healthy').length}
    assert.equal(services.length,4)
    return row
  }
  // Keep the workload and content checks identical across diagnostic and release runs.
  async function request(name){
    const path={queue,profile:'patients/'+patient.id,identity:'auth/me'}[name]
    const headers=path?{'Content-Type':'application/json',Authorization:'Bearer '+(name==='queue'?doctor.accessToken:token)}:{}
    const res=await fetch(origin+(path?'/api/v1/'+path:'/login'),{headers,redirect:'error',signal:AbortSignal.timeout(6000)})
    assert.equal(res.status,200)
    if(!path)assert.ok((await res.text()).includes('id="root"'))
    else {
      const data=await res.json()
      if(name==='queue')assert.ok(data.length===16 && data.every((r,i)=>r.tokenNumber===i+1 && r.status==='WAITING'))
      else assert.equal(name==='identity'?data.id:data.userId,user.user.id)
    }

  }
  for(let n=0;n<20;n++)for(const name of ['queue','profile','identity','html'])await request(name)
  const result=[]
  for(const [vu,seconds] of runs){
    const samples=[],times=[],perRoute={queue:[],identity:[],profile:[],html:[]}
    const slow=[],stalls=[]
    let errors=0,stop=false
    const start=performance.now(),end=start+seconds*1000
    let last=start
    const clock=setInterval(()=>{
      const now=performance.now()
      if(now-last>60)stalls.push({at:round(last-start),gap:round(now-last)})
      last=now
    },10)
    const monitor=(async()=>{
      while(!stop && performance.now()<end){
        try{
          const at=round(performance.now()-start)
          const s=await sample()
          s.window=[at,round(performance.now()-start)]
          samples.push(s)
          if(s.healthy!==4||s.mib>5600||s.cpu>950||s.connections>45)stop=true
        }catch(e){console.error('Resource sample failed',e.code);stop=true}
        for(let j=0;j<5&&!stop&&performance.now()<end;j++)await sleep(1000)
      }
    })()
    await Promise.all(Array.from({length:vu},async(_,i)=>{
      let n=i
      await sleep(i*8)
      while(!stop && performance.now()<end){
        const name=['queue','identity','queue','profile','html'][n++%5]
        const t=performance.now()
        
        try{await request(name)}catch{if(++errors>=5)stop=true}
        const elapsed=performance.now()-t

        if(elapsed>=300)slow.push({at:round(t-start),name,ms:round(elapsed)})
        times.push(elapsed);perRoute[name].push(elapsed)
        if(elapsed>5000)stop=true
        await sleep(250)
      }
    }))
    const duration=round((performance.now()-start)/1000)
    clearInterval(clock)
    const aborted=stop
    stop=true
    await monitor
    const report={vu,duration,errors,aborted,...stats(times),rps:round(times.length/duration),
      perRoute:Object.fromEntries(Object.entries(perRoute).map(([k,v])=>[k,stats(v)])),samples}
    result.push({...report,stalls,slowRequests:slow})
    fs.writeFileSync(output+'/load.json',JSON.stringify(result,null,2)+'\n')
    console.log(JSON.stringify({...report,samples:samples.length}))
    if(aborted || errors)throw Error('Resource or error limit')
  }
}
load().catch(e=>{console.error(e.message.slice(0,140));process.exitCode=1})
