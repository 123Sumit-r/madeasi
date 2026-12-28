// Run on the accounts build. All network fixtures stay in the browser.
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require('playwright')
const output = path.resolve(__dirname, '../../docs/day-28.3.3')
const day = '2026-12-28'
const stamp = day+'T10:00:00+05:30'
const patient = {id:1,fullName:'Anita Rao',madeasiHealthId:'TEST-001'}
const active = {
  appointment:41,state:'VIRTUAL_WAITING',arrival:'Not checked in',availability:'Open',
  updated:stamp,consultationsStarted:true,serving:'T-001',ahead:3,waitMin:2,waitMax:17,
  estimated:day+'T10:02:00',estimateInstant:day+'T10:02:00+05:30',
  arriveBy:day+'T09:52:00',leaveBy:day+'T09:32:00',travel:20,reportBy:day+'T10:05:00',
}
const checked = {...active,state:'WAITING',arrival:'Checked in',arriveBy:null,leaveBy:null,reportBy:null}
const second = {...checked,appointment:42,ahead:0,waitMin:0,waitMax:15,serving:'T-008',
  estimated:day+'T10:00:00',estimateInstant:stamp}
const unavailable = {...active,waitMin:null,waitMax:null,ahead:null,estimated:null,estimateInstant:null,
  arriveBy:null,leaveBy:null,guidance:'UNAVAILABLE'}
const first = {...active,serving:null,consultationsStarted:false}
const paused = {...unavailable,availability:'Queue paused'}
function snapshot(views) {
  const upcoming=views.map(v=>({
    id:v.appointment,doctorId:v.appointment,appointmentDate:day,slotTime:'10:00:00',
    status:v.state==='VIRTUAL_WAITING'?'CONFIRMED':v.state,queueToken:'T-009',
    checkedInAt:v.arrival==='Checked in'?stamp:null,
  }))
  return {
    serverTime:stamp,upcoming,appointments:upcoming,positions:views,history:[],notices:[],
    providers:{
      41:{doctor:'Dr Meera Shah',hospital:'Willow Clinic',specialization:'General Medicine',arrivalBuffer:10},
      42:{doctor:'Dr Dev Kapoor',hospital:'Lake Clinic',specialization:'Cardiology'},
    },
    meta:{41:{patientName:patient.fullName},42:{patientName:'Kiran Rao',isFamilyBooking:true,relationship:'Mother'}},
  }
}

async function run(browser) {
  const page=await browser.newPage({viewport:{width:1366,height:1040}})
  page.setDefaultTimeout(6500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    const payload=btoa(JSON.stringify({exp:Date.now()/1000+600}))
    sessionStorage.setItem('madeasi_auth_token','mock.'+payload+'.mock')
  })
  await page.routeWebSocket('**/api/live',ws=>ws.onMessage(msg=>{
    if (String(msg).startsWith('CONNECT')) ws.send('CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0')
  }))
  let views=[first],offline=false
  await page.route('**/api/**',route=>{
    const url=new URL(route.request().url()).pathname
    if (url.endsWith('/emergency-updates')) {
      if (offline) return route.abort('internetdisconnected')
      return route.fulfill({json:snapshot(views)})
    }
    const data={
      '/api/v1/auth/me':{id:1,role:'PATIENT',email:'patient@example.test'},
      '/api/v1/auth/verification-status':{emailVerified:true,emailVerificationRequired:false},
      '/api/v1/patients/user/1':patient,
      '/api/v1/consultations/mine':{records:[],followUps:[]},
      '/api/v1/search/options':{hospitals:[]},
    }
    return route.fulfill({json:data[url] || {content:[]}})
  })
  await page.goto('http://127.0.0.1:5188/dashboard/patient')
  await page.addStyleTag({content:'html{scroll-behavior:auto!important} header.sticky{position:static!important}'})
  const article=page.locator('#visit-41')
  const card=article.getByRole('region',{name:'Live queue'})
  const timer=card.getByRole('timer')
  const show=async (...next)=>{
    views=next
    const response=page.waitForResponse(r=>r.url().includes('/emergency-updates'))
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await response
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  }
  const check=async (name,pattern,hasTimer=false)=>{
    await card.getByText(pattern).first().waitFor()
    assert.equal(await timer.count(),hasTimer?1:0,name)
    assert.doesNotMatch(await card.innerText(),/\b(Idle|Pending|Estimate due|Not started|Virtual waiting|REST fallback)\b/i)
    console.log('PASS '+name)
  }
  const shot=async (name,locator=article)=>{
    await page.evaluate(()=>document.fonts.ready)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name)
    assert.ok(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth),'card overflow '+name)
    await locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await locator.screenshot({path:path.join(output,name+'.png'),animations:'disabled'})
  }
  await page.getByRole('banner').getByText('Live Updates Connected').waitFor()
  await check('doctor has not started',/hasn't started consultations yet/)
  await check('reception check-in still required',/verify your appointment and check in/)
  await shot('before-first-call')
  await show({...first,availability:'Before clinic hours'})
  await check('before clinic hours',/queue will start soon/)
  await show(active)
  await check('doctor attending an active token',/Doctor is attending token T-001/,true)
  await card.getByText('The doctor has started seeing patients.').waitFor()
  await check('estimated range',/approximately 2–17 minutes/,true)
  await shot('active-desktop')
  await show({...active,approaching:true})
  await check('turn approaching',/turn may be approaching/,true)
  await show(paused)
  await check('paused',/Consultations are temporarily paused/)
  assert.doesNotMatch(await card.innerText(),/T-001|Estimated consultation/)
  await page.setViewportSize({width:820,height:1100})
  await shot('paused-tablet')
  await show(unavailable)
  await check('unavailable estimate',/waiting time is not available yet/)
  assert.doesNotMatch(await card.innerText(),/patients.*ahead|patients waiting before/i)
  await shot('unavailable-tablet')
  await show({...unavailable,estimateInstant:active.estimateInstant})
  await check('estimate being calculated',/calculating your expected waiting time/)
  await show({...active,estimateInstant:day+'T10:00:02+05:30',waitMin:1})
  await timer.waitFor()
  await check('elapsed estimate',/updating your estimated waiting time/)
  assert.doesNotMatch(await card.innerText(),/1–17|Recommended departure/)
  await shot('updating-tablet')
  await show(checked)
  await check('checked in',/Your arrival has been confirmed/,true)
  await page.setViewportSize({width:390,height:960})
  await show({...second,appointment:41})
  await check('zero ahead',/No patients are currently ahead/)
  await check('zero lower bound without countdown',/approximately 0–15 minutes/)
  await shot('checked-in-mobile')
  await show({...checked,state:'CALLED',serving:'T-009'})
  await check('called',/proceed to the consultation room/)
  await shot('called-mobile')
  await show({...checked,state:'IN_CONSULTATION',serving:'T-009'})
  await check('in consultation',/currently in progress/)
  await shot('consultation-mobile')
  await show({...unavailable,serving:null,availability:'Clinic closed'})
  await check('clinic finished',/consultations are completed/)
  await show({...active,updated:day+'T09:58:31+05:30'},second)
  await card.getByText(/Doctor is attending token T-001/).waitFor()
  await check('stale snapshot',/trying to reconnect/)
  await page.getByRole('banner').getByText('Updates delayed').waitFor()
  await page.locator('#visit-42').getByText(/No patients are currently ahead/).waitFor()
  assert.doesNotMatch(await card.innerText(),/T-001|2–17|Recommended arrival|patients waiting before/i)
  await show(active)
  await check('fresh estimate restored',/approximately 2–17 minutes/,true)
  offline=true
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await check('connection lost',/trying to reconnect/)
  assert.doesNotMatch(await card.innerText(),/T-001|2–17|Recommended arrival|patients waiting before/i)
  await shot('connection-lost')
  offline=false
  await show(active,second)
  await page.setViewportSize({width:1366,height:1200})
  await check('independent appointments with matching token numbers',/Patients waiting before you: 3/,true)
  const family=page.locator('#visit-42')
  await family.getByText('Kiran Rao').waitFor()
  assert.match(await family.innerText(),/No patients are currently ahead/)
  assert.doesNotMatch(await family.innerText(),/2–17|T-001/)
  assert.doesNotMatch(await article.innerText(),/0–15|T-008/)
  await shot('family-desktop',page.locator('#my-appointments'))
  for (const width of [820,390,320]) {
    await page.setViewportSize({width,height:1200})
    await shot('active-'+width,width===320 ? card : article)
    assert.equal(await card.getByText('T-001',{exact:true}).evaluate(el=>el.getClientRects().length),1)
    assert.ok(await card.getByText(/verify your appointment/).evaluate(el=>el.getBoundingClientRect().height>0))
  }
  await show({...checked,state:'COMPLETED'})
  await page.getByText('Appointment History',{exact:true}).click()
  await article.getByText(/Your consultation has been completed/).waitFor()
  assert.equal(await timer.count(),0)
  await shot('completed-mobile')
  assert.deepEqual(errors,[])
  console.log('PASS consultation completed in history, responsive layouts and no browser errors')
}

async function main() {
  const {preview}=await import('vite')
  const server=await preview({root:path.resolve(__dirname,'..'),configFile:false,
    preview:{host:'127.0.0.1',port:5188,strictPort:true}})
  try {
    const browser=await chromium.launch({channel:'chrome',headless:true})
    try {await run(browser)} finally {await browser.close()}
  } finally {await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
