const assert=require('node:assert/strict')
const {setTimeout:sleep}=require('node:timers/promises')
require('./fixtures.cjs')(async({docker,sql,names,check,triage,book,read,queue,doctor})=>{
  const wait=async list=>{
    const end=Date.now()+120000
    while(!docker(['inspect','-f','{{.State.Health.Status}}',...list]).split(/\s+/).every(x=>x==='healthy')){
      assert.ok(Date.now()<end,'health timeout')
      await sleep(750)
    }
  }
  const snapshot=()=>sql("select md5(string_agg(row_to_json(a)::text,',' order by id)) from appointments a; select md5(string_agg(row_to_json(t)::text,',' order by id)) from ai_triage_logs t;")
  const [pg,ai,backend,frontend]=names
  await check()
  docker(['stop',ai])
  try{
    const r=await triage()
    assert.ok(r.fallbackUsed && !r.aiServiceAvailable && r.disclaimer)
    assert.equal((await book('09:30')).status,'WAITING')
    assert.equal((await read(queue,doctor.accessToken)).length,2)
    console.log('AI outage fallback and booking verified')
  }finally{docker(['start',ai]);await wait([ai])}
  for(const target of [ai,frontend,backend,pg,'stack']){
    const before=snapshot(),t=Date.now()
    if(target==='stack'){
      docker(['stop',frontend,backend])
      docker(['restart',pg,ai])
      await wait([pg,ai])
      docker(['start',backend]);await wait([backend])
      docker(['start',frontend])
    }else docker(['restart',target])
    await wait(names)
    assert.equal(snapshot(),before)
    await check()
    assert.equal((await triage()).fallbackUsed,false)
    console.log(target,Date.now()-t,'ms including probes')
  }
})
