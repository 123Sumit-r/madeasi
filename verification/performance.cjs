const assert=require('node:assert/strict')
const {setTimeout:sleep}=require('node:timers/promises')
const fs=require('node:fs')
const exec=require('node:util').promisify(require('node:child_process').execFile)
const round=x=>+x.toFixed(2)
const mode=process.argv[2] || 'original'
assert.ok(['original','before','after','sustained'].includes(mode))
const diagnostic=mode==='before'||mode==='after'
const runs=diagnostic?[[25,20],[25,60]]:mode==='sustained'?[[25,300]]:[[5,15],[10,300],[25,20]]
function stats(times){
  if(!times.length)return {n:0}
  times.sort((a,b)=>a-b)
  const q=p=>round(times[Math.ceil(p*times.length)-1])
  return {n:times.length,min:round(times[0]),median:q(.5),p95:q(.95),p99:q(.99),max:q(1),
    slow:times.filter(t=>t>=300).length}
}
require('./fixtures.cjs')(async({project,names,pg,db,sql,origin,measure,login,read,user,patient,token,queue,doctor,book,date,triage,ids})=>{
  const active=async()=>{
    const list=await read(queue,doctor.accessToken)
    assert.equal(list.length,16)
    assert.ok(list.every((r,i)=>r.tokenNumber===i+1 && r.status==='WAITING'))
  }
  const profile=async()=>assert.equal((await read('patients/'+patient.id)).userId,user.user.id)
  const identity=async()=>assert.equal((await read('auth/me')).id,user.user.id)
  const page=async()=>{
    const res=await fetch(origin+'/login',{redirect:'error',signal:AbortSignal.timeout(6000)})
    assert.ok(res.ok && (await res.text()).includes('id="root"'))
  }
  await measure('HTML',80,4,page)
  await measure('identity',80,4,identity)
  await measure('profile',80,4,profile)
  let slot=1
  await measure('booking',20,1,async()=>{
    const i=slot++
    const day=new Date(Date.parse(date)+Math.floor(i/16)*86400000).toISOString().slice(0,10)
    const time=String(9+Math.floor(i%16/2)).padStart(2,'0')+(i%2?':30':':00')
    assert.equal((await book(time,day)).tokenNumber,i%16+1)
  })
  await measure('active queue',80,4,active)
  await measure('all queue',80,4,async()=>assert.equal((await read(queue+'&activeOnly=false',doctor.accessToken)).length,16))
  await measure('triage',20,2,async()=>{
    const r=await triage()
    assert.ok(r.aiServiceAvailable && !r.fallbackUsed && r.disclaimer)
  })
  await measure('login',10,1,async()=>assert.equal((await login('patient')).user.id,user.user.id))
  const plan=sql("explain (analyze,buffers) select * from appointments where hospital_id="+ids.hospitalId+
    " and doctor_id="+ids.doctorId+" and appointment_date='"+date+"' and status in ('BOOKED','WAITING','IN_CONSULTATION') order by priority_level,token_number")
  const output='docs/day-10/'+project+'-'+mode
  fs.mkdirSync(output,{recursive:true})
  fs.writeFileSync(output+'/queue-plan.txt',plan+'\n')
  if(diagnostic){
    const selects=()=>Number(sql("select coalesce(sum(calls),0) from pg_stat_statements where userid='mq_runtime'::regrole and query ilike 'select %'"))
    const queries={}
    for(const [name,call] of Object.entries({queue:active,profile,identity})){
      const before=selects()
      for(let i=0;i<20;i++)await call()
      queries[name]=(selects()-before)/20
    }
    console.log('Mean runtime SELECTs per request',queries)
    fs.writeFileSync(output+'/queries.json',JSON.stringify(queries,null,2)+'\n')
  }
  async function cli(...args){return (await exec('docker',['--context','desktop-linux',...args],{timeout:16000})).stdout.trim()}
  async function sample(){
    const data=(await cli('stats','--no-stream','--format','{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}',...names)).split(/\r?\n/)
    const services=data.map(line=>{
      const [name,cpu,mem]=line.split('|')
      return {name,cpu:parseFloat(cpu),mib:round(parseFloat(mem)*(mem.split('/')[0].includes('GiB')?1024:mem.split('/')[0].includes('KiB')?1/1024:1))}
    })
    const sessions=await cli('exec',pg,'psql','-X','-U','mq_init','-d',db,'-Atc',
      "select count(*),count(*) filter(where state='active'),count(*) filter(where wait_event_type='Lock') from pg_stat_activity where usename='mq_runtime'")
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
    if(diagnostic){
      assert.ok(res.headers.has('x-qa-time'))
      if(path)assert.ok(res.headers.has('x-qa-upstream'))
      return [+res.headers.get('x-qa-time')*1000,+res.headers.get('x-qa-upstream')*1000]
    }
  }
  const result=[]
  for(const [vu,seconds] of runs){
    const samples=[],times=[],perRoute={queue:[],identity:[],profile:[],html:[]}
    const nginx=[],upstream=[],outside=[],slow=[],stalls=[]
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
        }catch{stop=true}
        for(let j=0;j<10&&!stop&&performance.now()<end;j++)await sleep(1000)
      }
    })()
    await Promise.all(Array.from({length:vu},async(_,i)=>{
      let n=i
      await sleep(i*8)
      while(!stop && performance.now()<end){
        const name=['queue','identity','queue','profile','html'][n++%5]
        const t=performance.now()
        let timing
        try{timing=await request(name)}catch{if(++errors>=5)stop=true}
        const elapsed=performance.now()-t
        if(timing){
          nginx.push(timing[0])
          if(name!=='html')upstream.push(timing[1])
          outside.push(elapsed-timing[0])
        }
        if(elapsed>=300)slow.push({at:round(t-start),name,ms:round(elapsed),nginx:timing?.[0],upstream:timing?.[1]})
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
    if(diagnostic)Object.assign(report,{nginx:stats(nginx),upstream:stats(upstream),outside:stats(outside)})
    result.push({...report,stalls,slowRequests:slow})
    fs.writeFileSync(output+'/load.json',JSON.stringify(result,null,2)+'\n')
    console.log(JSON.stringify({...report,samples:samples.length}))
    if(aborted || errors)throw Error('Resource or error limit')
  }
})
