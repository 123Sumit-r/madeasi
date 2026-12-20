// Interactive, local V1.1 only. No Gmail access, screenshots, tracing or request-body capture.
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const { setTimeout: delay } = require('node:timers/promises')
const origin = 'http://127.0.0.1:18113'
const backend = 'madeasi-v11-backend-1'
const check = value => { if (!value) throw Error('Workflow stopped') }
const docker = (...args) => execFileSync('docker',['--context','desktop-linux',...args],
  {encoding:'utf8',stdio:'pipe',timeout:15000})
const markers = () => docker('logs','--tail','400',backend)
async function accepted(event) {
  for (let i=0;i<12;i++) {
    const result=markers().split('\n').find(line=>line.includes('Day13 event='+event+' '))
    if(result) {
      const match=/http=(\d{3}) accepted=(true|false)/.exec(result)
      console.log(event, 'Resend', match ? match[0] : 'unconfirmed')
      check(match && match[2]==='true')
      return
    }
    await delay(1200)
  }
  throw Error('Unconfirmed')
}
function watch(page, endpoint, timeout=20000) {
  return page.waitForResponse(r=>r.url()===origin+'/api/v1/auth/'+endpoint &&
    r.request().method()==='POST',{timeout}).then(response=>{
    console.log('Frontend',endpoint,'HTTP',response.status())
    check(response.ok())
  })
}
async function submit(page, endpoint, label) {
  await Promise.all([watch(page,endpoint), page.getByRole('button',{name:label,exact:true}).click()])
}
async function forgot(page, alias, resetOnly=false, pair=false) {
  await page.goto(origin+'/forgot-password')
  await page.locator('input[name=email]').fill(alias)
  const marker=fs.openSync(pair ? '.beta-private/resend-dashboard-recovery.attempted' :
    resetOnly ? '.beta-private/resend-dashboard-reset.attempted' :
    '.beta-private/resend-recovery.attempted','wx')
  fs.closeSync(marker)
  await submit(page,'forgot-password','Send reset link')
  await accepted('reset')
}
async function run() {
  const pair=process.argv[2]==='--approved-recovery-pair'
  const resetOnly=pair || process.argv[2]==='--approved-one-reset'
  const registration=process.argv[2]==='--approved-registration-four'
  const recoveryOnly=resetOnly || process.argv[2]==='--resume-recovery'
  const session=pair ? '.beta-private/resend-dashboard-recovery.started' :
    registration ? '.beta-private/resend-dashboard-registration.started' :
    resetOnly ? '.beta-private/resend-dashboard-reset.started' : '.beta-private/resend-dashboard.started'
  check((registration || recoveryOnly || process.argv[2]==='--approved-six') && fs.existsSync(session))
  const alias=fs.readFileSync(registration ? session : 0,'utf8').trim()
  check(/^tester-[a-f0-9]{16}@beta\.example\.test$/.test(alias))
  const log=markers()
  const scope=pair?'recovery-only':registration?'registration-only':resetOnly?'reset-once':'day13'
  check(log.includes('Day13 provider=resend supervised=true paired=true scope='+scope))
  if(resetOnly) {
    check(!log.includes('Day13 event='))
  } else if(recoveryOnly) {
    check(fs.existsSync('.beta-private/resend-frontend.attempted') &&
      log.includes('Day13 event=resend http=200 accepted=true') && !log.includes('Day13 event=reset '))
  } else check(!log.includes('Day13 event='))
  const browser=await chromium.launch({channel:'chrome',headless:recoveryOnly,
    env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!/PASSWORD|TOKEN|SECRET|KEY|EMAIL|RESEND|DEBUG/i.test(k)))})
  let started=false
  try {
    const page=await browser.newPage({viewport:null})
    page.setDefaultTimeout(12000)
    if(recoveryOnly) {
      await forgot(page,alias,resetOnly,pair)
      return
    }
    await page.goto(origin+'/register#demo='+alias.slice(7,23))
    check(await page.getByTestId('demo-email').textContent()===alias)
    // Keep the generated demo password only in this browser test process until the login check.
    const password=registration ? await page.getByTestId('demo-password').textContent() : null
    const marker=fs.openSync(registration ? '.beta-private/resend-dashboard-registration.attempted' :
      '.beta-private/resend-frontend.attempted','wx')
    fs.closeSync(marker)
    started=true
    await submit(page,'register','Register demo patient')
    await page.waitForURL(origin+'/verification-pending')
    await accepted('registration')
    await delay(3000)
    await submit(page,'resend-verification','Resend verification')
    await accepted('resend')
    console.log('Waiting for the owner to open the newest verification link in this same tab and confirm.')
    await watch(page,'verify-email',30*60*1000)
    await page.waitForURL(origin+'/email-verified')
    await accepted('verified')
    await accepted('welcome')
    if(registration) {
      const login=await browser.newPage()
      await login.goto(origin+'/login')
      await login.locator('#login-identifier').fill(alias)
      await login.locator('#login-password').fill(password)
      await Promise.all([watch(login,'login'),login.locator('#login-password').press('Enter')])
      await login.waitForURL(origin+'/dashboard/patient')
      console.log('Fresh patient login reached the dashboard.')
      return
    }
    await delay(3000)
    const recovery=await page.context().newPage()
    await forgot(recovery,alias)
    console.log('Waiting for the owner to open the reset link in the recovery tab and set a demo password.')
    await watch(recovery,'reset-password',15*60*1000)
    await accepted('changed')
    const old=page.waitForResponse(r=>r.url()===origin+'/api/v1/auth/me')
    await page.reload()
    const status=(await old).status()
    console.log('Prior session HTTP',status)
    check(status===401)
  } catch {
    console.error('Workflow paused. Check the application event markers. Do not repeat requests.')
    process.exitCode=1
    if(started && browser.isConnected()) await Promise.race([delay(15*60*1000),new Promise(resolve=>browser.once('disconnected',resolve))])
  } finally { await browser.close() }
}
run().catch(()=>{console.error('Workflow preflight failed. No retries.');process.exitCode=1})
