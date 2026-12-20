const common=require('./qa.cjs')
const {origin,assert,api,request,accounts}=common
const {accountsMode,sql,compose,docker,inboxPort,service}=require('./manage.cjs')
assert.ok(accountsMode && inboxPort===18116)
const fs=require('node:fs'), crypto=require('node:crypto')
const {chromium}=require('playwright')
const {setTimeout:wait}=require('node:timers/promises')
const day=process.argv.includes('--day12')?12:13
const out='docs/'+common.evidenceFolder, folder='docs/screenshots/'+common.evidenceFolder
if (process.argv.includes('--email-check')) {
  const config=JSON.parse(docker(['inspect',service('backend')]))[0].Config.Env
  assert.ok(config.includes('EMAIL_PROVIDER=smtp') && config.includes('SMTP_HOST=mailpit')
    && !config.some(v=>v.startsWith('RESEND_API_KEY=')), 'QA requires local Mailpit only')
}
for(const dir of [out,folder])fs.mkdirSync(dir,{recursive:true})
const secrets=[],layouts=[],results=[]
const pass=()=>crypto.randomUUID()
const identity=async()=> (await import('../frontend/src/beta/config.js')).demoIdentity()
const step=label=>{console.log(label);results.push(label)}
const inbox=async path=>{
  const r=await fetch('http://127.0.0.1:'+inboxPort+'/api/v1/'+path,{redirect:'error',signal:AbortSignal.timeout(5000)})
  assert.equal(r.status,200)
  return r.json()
}
const seen=new Set()
const messageLayouts=new Map()
async function checkEmailLayouts(browser) {
  assert.equal(messageLayouts.size,6)
  const page=await browser.newPage({javaScriptEnabled:false})
  await page.route('**/*',route=>route.abort())
  try {
    for (const [subject,html] of messageLayouts) {
      await page.setContent(html)
      for(const width of [320,390,768]) {
        await page.setViewportSize({width,height:850})
        const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1
          && parseFloat(getComputedStyle(document.querySelector('main p')).fontSize)>=16
          && document.querySelector('a').getBoundingClientRect().right<=innerWidth)
        assert.ok(fits,'Email layout failed for '+subject+' at '+width)
      }
    }
    step('Six email bodies checked for mobile overflow, action visibility and body font at 320, 390 and 768 pixels')
  } finally {await page.close()}
}
async function ignoreEarlierMessages() {
  for(const item of (await inbox('messages?limit=100')).messages)seen.add(item.ID)
}
async function mail(email,subject,route){
  for(let n=0;n<45;n++){
    const all=await inbox('messages?limit=100')
    const row=all.messages.find(m=>!seen.has(m.ID)&&m.Subject.endsWith(subject)&&m.To.some(a=>a.Address===email))
    if(row){
      const m=await inbox('message/'+row.ID)
      seen.add(row.ID)
      assert.ok(m.Text.includes('MADEASI')&&m.HTML.includes('<a')&&m.HTML.includes('Academic demonstration'))
      if(process.argv.includes('--email-check')){
        const bodies=[m.Text,m.HTML]
        for(const body of bodies){
          assert.ok(body.includes('Never share this message') && !body.includes(email))
          assert.ok(!/symptom|diagnosis|medical record|SIM-|DEMO-|eyJ[\w-]+\.[\w-]+\./i.test(body))
          if(route)assert.ok(body.includes(route==='reset-password'?'15 minutes':'24 hours'))
          else assert.ok(body.includes(origin+'/login'))
        }
        messageLayouts.set(subject,m.HTML.replace(/#token=[\w-]{43}/g,'#redacted'))
      }
      if(!route){
        assert.ok(!m.Text.includes('#token=')&&!m.HTML.includes('#token='))
        return
      }
      const url=m.Text.match(/http:\/\/127\.0\.0\.1:\d+\/[\w-]+#token=[\w-]{43}/)?.[0]
      assert.ok(url&&url.startsWith(origin+'/'+route+'#token=')&&m.HTML.includes(url))
      const token=url.split('token=')[1]
      secrets.push(token)
      return {url,token}
    }
    await wait(250)
  }
  throw Error('Mail missing: '+subject)
}
async function register(x){
  const {email,phone,password,role}=x
  secrets.push(password)
  return api('auth/register',null,{email,phone,password,role},201)
}
const signin=(x,status=200)=>api('auth/login',null,{identifier:x.email,password:x.password},status)
const forgot=(email,code=202)=>api('auth/forgot-password',null,{email},code)
const reset=(token,newPassword)=>({token,newPassword,confirmPassword:newPassword})
const hash=token=>crypto.createHash('sha256').update(token).digest('hex')
async function layout(p,name){
  for(const width of [375,390,768,1366,1920]){
    await p.setViewportSize({width,height:width<500?844:940})
    await p.waitForTimeout(130)
    const bounds=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,
      heading:!!document.querySelector('main h1'),clean:!location.href.includes('token=')}))
    assert.ok(bounds.overflow<=1 && bounds.heading && bounds.clean)
    layouts.push({name,width,...bounds})
    if([390,1366].includes(width))await p.screenshot({path:folder+'/'+name+'-'+width+'.png',fullPage:true,
       mask:[p.locator('input,code'),p.getByText(/@beta\.example\.test/)]})
  }
}
async function chrome(fn){
  const browser=await chromium.launch({channel:'chrome',headless:true,
    env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!/PASSWORD|TOKEN|SECRET|KEY/i.test(k)))})
  try{
    const page=await browser.newPage()
    page.setDefaultTimeout(8000)
    const unsafe=[]
    page.on('request',r=>{
      if(!r.url().startsWith(origin+'/')||r.url().includes('token=')||r.headers().referer)unsafe.push(true)
    })
    page.on('pageerror',()=>unsafe.push(true))
    await fn(page)
    assert.equal(unsafe.length,0)
  }finally{await browser.close()}
}
async function recoveryUI(p,x,previous){
  await p.goto(origin+'/login')
  await p.getByText('Forgot Password?').click()
  await layout(p,'forgot')
  await p.locator('[name=email]').fill(x.email)
  await p.getByText('Send reset link').click()
  await p.getByText('Check your inbox').waitFor()
  await layout(p,'sent')
  const {url,token}=await mail(x.email,'Reset your password','reset-password')
  await p.goto(url)
  await p.getByText('Choose a new password',{exact:true}).waitFor()
  await layout(p,'reset')
  const fresh=pass()
  secrets.push(fresh)
  await p.locator('#newPassword').fill(fresh)
  await p.locator('#confirmPassword').fill(pass())
  await p.getByText('Reset password',{exact:true}).click()
  await p.getByText('Passwords do not match.').waitFor()
  await p.locator('#confirmPassword').fill(fresh)
  await p.getByText('Reset password',{exact:true}).click()
  await p.getByText('Password changed',{exact:true}).waitFor()
  await layout(p,'changed')
  await mail(x.email,'Password changed')
  await signin(x,401)
  await api('auth/me',previous,null,401)
  await api('auth/reset-password',null,reset(token,pass()),400)
  await p.goto(origin+'/reset-password')
  await p.getByText('Invalid or expired link').waitFor()
  await layout(p,'invalid')
  step('Recovery UI, Mailpit multipart messages, mismatch, change, old login and JWT denial, replay')
  return {...x,password:fresh}
}
function finish(name){
  for(const s of ['backend','frontend','mailpit','postgres']){
    const capture=require('node:child_process').spawnSync('docker',['--context','desktop-linux','logs',service(s),'--tail','1500'],{encoding:'utf8',maxBuffer:10000000})
    assert.equal(capture.status,0)
    const logs=capture.stdout+capture.stderr
    assert.ok(!secrets.some(k=>logs.includes(k))&&!/eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(logs))
  }
  step('No test secret matched the last 1500 service log lines per container')
  fs.writeFileSync(out+'/'+name+'.json',JSON.stringify({at:new Date(),origin,results,layouts,checks:common.checks},null,2)+'\n')
}
function fail(e){
  console.error(e.name,e.stack.split('\n').filter(l=>/\.cjs:\d+/.test(l)).slice(0,3),common.checks.slice(-3))
  process.exitCode=1
}
module.exports={...common,accounts,sql,compose,docker,service,wait,day,out,folder,secrets,pass,identity,step,mail,register,signin,forgot,reset,hash,layout,chrome,recoveryUI,finish,fail,ignoreEarlierMessages,checkEmailLayouts}
