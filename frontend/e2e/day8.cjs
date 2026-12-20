// Run against a fresh, isolated local PostgreSQL database only. See TEST_REPORT.md.
const { chromium } = require('playwright')
const bcrypt = require('bcryptjs')
const { randomBytes } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')

const db = process.env.E2E_DB || ''
const day10 = process.env.E2E_PROJECT?.startsWith('mqday10-')
const day9 = process.env.E2E_PROJECT ? require('./day9.cjs')(process.env.E2E_PROJECT, db) : null
if (!day9) assert.match(db, /^mq_d8_ui_[a-f0-9]{6,16}$/)
const localAccounts = process.env.E2E_LOCAL_ACCOUNTS === '1'
if (localAccounts) {
  assert.ok(!day9 && process.env.PGPORT === '15439')
  assert.equal(process.env.DB_URL, 'jdbc:postgresql://127.0.0.1:15439/' + db)
}
const origin = localAccounts ? 'http://localhost:5173' : 'http://127.0.0.1:5173'
const password = randomBytes(20).toString('hex') + 'Aa!'
const patientPassword = localAccounts ? randomBytes(6).toString('base64url') : password
const runId = randomBytes(4).toString('hex')
const email = role => (role === 'admin' ? 'synthetic.system.administrator.long.address' : role) + '.' + runId + '@example.test'
const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
// Replays must not replace screenshots from an earlier candidate.
const output = localAccounts ? path.resolve(__dirname, '../../.verification-logs/local-ui') : day9
  ? path.resolve(__dirname, '../../.verification-logs', process.env.E2E_PROJECT, 'screenshots')
  : path.resolve(__dirname, '../../docs/screenshots/day-8')
const sizes = [[375,812],[390,844],[768,1024],[1366,768],[1920,1080]]
const problems = new Set()
const checks = []
let stage = 'setup'
let seeded = false
function step(name) {
  stage = name
  console.log('Checking', name)
}
function sql(input) {
  if (day9) return day9.sql(input)
  return execFileSync(process.env.PSQL || 'psql', [
    '-X', '-w', '-h', '127.0.0.1', '-U', process.env.DB_USERNAME || 'postgres',
    '-d', db, '-v', 'ON_ERROR_STOP=1', '-qAt'
  ], { input, encoding: 'utf8', stdio: ['pipe','pipe','pipe'],
    env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD } }).trim()
}

async function api(route, body, token, status = 201) {
  const res = await fetch(origin + '/api/v1/' + route, {
    method: body ? 'POST' : 'GET', redirect: 'error',
    headers: { 'Content-Type':'application/json', ...(token && { Authorization:'Bearer ' + token }) },
    body: body && JSON.stringify(body)
  })
  assert.equal(res.status, status, route + ' HTTP ' + res.status)
  return res.json()
}

async function fixtures() {
  assert.equal(sql('select count(*) from users'), '0', 'Use a fresh browser test database')
  // Only the privileged fixture requires direct provisioning. Prove the API points
  // at this exact empty DB using its random login before any other setup.
  sql(`begin;
       insert into users(email,phone,password_hash,role,is_verified)
       values ('${email('admin')}','+919000000001','${bcrypt.hashSync(password, 10)}','SYSTEM_ADMIN',true);
       insert into audit_logs(actor_user_id,target_table,action)
       select id,'fixture_view','VIEW' from users where email='${email('admin')}';
       commit;`)
  seeded = true
  const admin = await api('auth/login', {identifier:email('admin'),password}, null, 200)
  assert.equal(admin.user.role,'SYSTEM_ADMIN')
  await api('auth/me', null, null, 401)
  async function staff(name,role,phone) {
    const body = {email:email(name),phone,role,password}
    await api('auth/register',body,null,400)
    await api('users',body,admin.accessToken)
    return api('auth/login',{identifier:body.email,password},null,200)
  }
  const manager = await staff('hospital','HOSPITAL_ADMIN','+919000000002')
  const doctor = await staff('doctor','DOCTOR','+919000000003')
  await api('audit-logs/action/VIEW',null,doctor.accessToken,403)
  const hospital = await api('hospitals',{
    adminUserId:manager.user.id, registrationNumber:'QA-H-'+runId, name:'Day Eight Clinic',
    hospitalType:'CLINIC', email:'clinic@example.test', phone:'+919000000005',
    addressLine:'1 Test Road',city:'Bengaluru',state:'Karnataka',pincode:'560001',
    totalBeds:10,availableIcuBeds:2,emergencyAvailable:true
  }, manager.accessToken)
  const profile = await api('doctors',{
    userId:doctor.user.id,hospitalId:hospital.id,medicalLicenseNo:'QA-D-'+runId,
    fullName:'Dr Test',specialization:'General Medicine',department:'OPD',qualification:'MBBS',
    experienceYears:3,consultationFee:500,emergencyPriorityFee:750,avgConsultationMins:15
  }, manager.accessToken)
  return {manager,admin,doctor,hospital,profile}
}

function cleanup() {
  if (!seeded) return
  // Match this run only. No truncation or cascading drops.
  const ids = ['admin','hospital','doctor','patient'].map(r => "'" + email(r) + "'").join(',')
  sql(`begin;
    create temporary table qa_users as select id from users where email in (${ids});
    create temporary table qa_patients as select id from patients where user_id in (select id from qa_users);
    delete from notifications where user_id in (select id from qa_users);
    delete from ai_triage_logs where patient_id in (select id from qa_patients);
    delete from appointments where patient_id in (select id from qa_patients);
    delete from audit_logs where actor_user_id in (select id from qa_users);
    delete from hospital_services where hospital_id in (select id from hospitals where admin_user_id in (select id from qa_users));
    delete from patients where id in (select id from qa_patients);
    delete from doctors where user_id in (select id from qa_users);
    delete from hospitals where admin_user_id in (select id from qa_users);
    delete from users where id in (select id from qa_users);
    commit;`)
  assert.equal(sql('select count(*) from users'), '0')
  seeded = false
  console.log('Fixture cleanup verified')
}

const button = (p, name) => p.getByRole('button',{name,exact:true})
const see = (p, text) => p.getByText(text,{exact:typeof text === 'string'}).first().waitFor()
async function screenshot(p, label, fullPage = true) {
  if (localAccounts) return
  if (fullPage) await p.evaluate(() => scrollTo({top:0,behavior:'instant'}))
  await p.screenshot({
    path:path.join(output,label+'.png'), fullPage,animations:'disabled',
    mask:[p.locator('p,span,strong').filter({hasText:/@example\.test|MID-\d/})],
    maskColor:'#cbd5e1'
  })
}
async function layout(p, label, capture = true) {
  for (const [width,height] of sizes) {
    await p.setViewportSize({width,height})
    await p.evaluate(() => document.fonts.ready)
    const errors = await p.evaluate(() => {
      const bad = []
      if (document.documentElement.scrollWidth > innerWidth) bad.push('page overflow')
      for (const el of document.querySelectorAll('button,select,input,textarea,h1,h2,h3,table,nav,a,p,[role=alert]')) {
        const box = el.getBoundingClientRect()
        if (!box.width || !box.height) continue
        const key = el.tagName + '.' + el.className.split(' ')[0]
        if (box.right > innerWidth+1 || box.left < -1) bad.push(key+' offscreen')
        if (parseFloat(getComputedStyle(el).fontSize) < 10) bad.push(key+' small')
        if (!el.matches('input,textarea,select') && el.scrollWidth > el.clientWidth+2 && el.clientWidth) bad.push(key+' clipped')
      }
      return [...new Set(bad)]
    })
    checks.push({label,width,height,errors})
    if (errors.length) {
      console.log('Layout',label,width,errors)
      problems.add(label+' '+width)
    }
    const menu = button(p,'Toggle Navigation Menu')
    if (await menu.isVisible()) {
      await menu.click()
      await p.locator('header a[href="/"]:visible').nth(1).waitFor()
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
        console.log('Menu overflow',label,width)
        problems.add('menu '+label+' '+width)
      }
      await menu.click()
    }
    if (capture) await screenshot(p,label+'-'+width)
  }
  await p.setViewportSize({width:1366,height:768})
}
async function page(browser) {
  const p = await browser.newPage({viewport:{width:1366,height:768}})
  p.setDefaultTimeout(7000)
  await p.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort())
  p.on('pageerror',e=>problems.add('JS '+e.name))
  p.on('console',msg=>{
    if(msg.type()==='error' && !msg.text().includes('409')) problems.add('console error on '+new URL(p.url()).pathname)
  })
  p.on('requestfailed',r=>{
    if(r.failure()?.errorText!=='net::ERR_ABORTED') problems.add('network '+new URL(r.url()).pathname)
  })
  p.on('response',r=>{
    if(r.status()>=400) {
      const where = new URL(r.url()).pathname
      console.log('HTTP',r.status(),where)
      if (!(where==='/api/v1/appointments' && r.status()===409)) problems.add(where+' '+r.status())
    }
  })
  return p
}
async function login(browser, role) {
  step(role+' login')
  const p = await page(browser)
  await p.goto(origin+'/login')
  if (!checks.some(c=>c.label==='login')) {
    await p.locator('form input[type=password]').waitFor()
    await layout(p,'login',false)
  }
  await p.locator('form input[type=text]').fill(email(role))
  await p.locator('form input[type=password]').fill(role === 'patient' ? patientPassword : password)
  if (day10 && role==='doctor') {
    await p.route('**/api/v1/auth/login', async route=>{
      await new Promise(resolve=>setTimeout(resolve,350))
      await route.continue()
    }, {times:1})
    await p.locator('form input[type=password]').press('Enter')
    await see(p,/Signing In/)
    assert.ok(await p.locator('form button[type=submit]').isDisabled())
  } else await p.locator('form button[type=submit]').click()
  await p.waitForURL(origin+'/dashboard/'+role,{timeout:15000})
  await p.locator('main h2').first().waitFor()
  return p
}
async function restricted(p, other) {
  await p.goto(origin+'/dashboard/'+other)
  await see(p,'Access Restricted (403)')
  await p.getByRole('link',{name:'Go to My Dashboard'}).click()
  await p.locator('main h2').first().waitFor()
}
async function logout(p) {
  await button(p,'Sign Out').click()
  await p.waitForURL(origin+'/login')
  await p.goto(origin+'/dashboard')
  await p.waitForURL(origin+'/login')
  await p.close()
}
async function register(browser) {
  step('registration')
  const p = await page(browser)
  await p.goto(origin+'/register')
  await p.locator('#reg-role').waitFor()
  if (day10) {
    assert.equal(await p.locator('#reg-role option').count(),1)
    await p.locator('#reg-email').focus()
    await p.keyboard.press('Tab')
    assert.ok(await p.locator('form input:focus').count())
    await p.locator('form button[type=submit]').click()
    assert.ok(await p.locator('form input:invalid').count())
  }
  await layout(p,'register',false)
  if (localAccounts) {
    await require('./local-accounts.cjs')({p, origin, email:email('patient'), sql, step, see, password:patientPassword})
    return logout(p)
  }
  for(const [name,value] of Object.entries({
    email:email('patient'),phone:'+919000000004',fullName:'Test Patient',dob:'1990-01-01',
    password,confirmPassword:password
  })) await p.locator('[name="'+name+'"]').fill(value)
  await p.locator('form button[type=submit]').click()
  await p.getByRole('link',{name:'Open My Dashboard'}).click()
  await see(p,'Test Patient')
  await logout(p)
}
async function choose(p,search) {
  if(search) {
    step('hospital search with initial hospital already selected')
    await p.getByPlaceholder('Search hospital name...').fill('Day Eight')
    const response = p.waitForResponse(r=>r.url().includes('/hospitals/search?name=Day'))
    await button(p,'Search').click()
    await response
    await p.waitForLoadState('networkidle')
  }
  const selects = p.locator('main select')
  assert.match(await selects.first().innerText(),/Day Eight Clinic/)
  await selects.nth(1).selectOption({index:1})
  assert.match(await selects.nth(1).innerText(),/Dr Test/)
  await p.locator('input[type=date]').first().fill(date)
  await button(p,'09:00').click()
}
async function patient(browser) {
  await register(browser)
  const p = await login(browser,'patient')
  await p.reload()
  await see(p,'Test Patient')
  await restricted(p,'admin')
  const second = await login(browser,'patient')
  await choose(second,false)
  await choose(p,true)
  await p.getByPlaceholder('Search hospital name...').fill('Unlisted clinic')
  await button(p,'Search').click()
  await see(p,/No hospitals found/)
  assert.equal(await p.locator('main select').nth(1).locator('option').count(),1)
  await choose(p,true)
  step('book and conflict')
  await p.getByPlaceholder('Reason for visit').fill('Slot test')
  await button(p,'Confirm Appointment').click()
  await see(p,/Appointment booked/)
  const conflict = second.waitForResponse(r=>r.url().endsWith('/appointments') && r.request().method()==='POST')
  await button(second,'Confirm Appointment').click()
  assert.equal((await conflict).status(),409)
  await see(second,/no longer available/i)
  assert.equal(await button(second,'09:00').count(),0)
  assert.ok(await button(second,'Confirm Appointment').isDisabled())
  await layout(second,'conflict',false)
  await second.setViewportSize({width:390,height:844})
  await second.getByRole('alert').scrollIntoViewIfNeeded()
  await screenshot(second,'conflict-390',false)
  await second.close()
  step('reschedule and cancel')
  await button(p,'Reschedule').click()
  await p.locator('select').filter({hasText:'Choose slot'}).selectOption({label:'09:30'})
  await button(p,'Save Slot').click()
  await see(p,/rescheduled to .*09:30/)
  await button(p,'Cancel').click()
  await see(p,/Appointment cancelled/)
  await see(p,'CANCELLED')
  const refreshed = p.waitForResponse(r=>r.url().includes('/appointments/availability'))
  await button(p,'Refresh Slots').click()
  assert.ok((await (await refreshed).json()).some(slot=>slot.startsWith('09:30')))
  await button(p,'09:30').waitFor()
  await button(p,'09:30').click()
  await p.getByPlaceholder('Reason for visit').fill('Queue test')
  await button(p,'Confirm Appointment').click()
  await see(p,/Appointment booked/)
  await see(p,'WAITING')
  await button(p,'11:00').click()
  await p.getByPlaceholder('Reason for visit').fill('Absent test')
  await button(p,'Confirm Appointment').click()
  await see(p,/Absent test/)
  step('triage')
  const assess = button(p,'Run Preliminary Assessment')
  await assess.click()
  await see(p,/Describe your symptoms to run/)
  const ages = p.locator('select').filter({hasText:'Pediatric'})
  assert.equal(await ages.inputValue(),'ADULT')
  assert.deepEqual(await ages.locator('option').evaluateAll(opts=>opts.map(o=>o.value)),['CHILD','ADULT','SENIOR'])
  await p.locator('input[type=number]').first().fill('0')
  await p.getByPlaceholder(/Describe symptoms/).fill('Severe chest pain and difficulty breathing')
  const triage = p.waitForResponse(r=>r.url().endsWith('/ai-triage/assess'))
  await assess.click()
  const response = await triage
  assert.equal(response.request().postDataJSON().durationDays,0)
  const result = await response.json()
  assert.equal(result.aiServiceAvailable,true)
  assert.equal(result.fallbackUsed,false)
  await see(p,'AI Live Service')
  await see(p,/Urgency: CRITICAL/)
  assert.ok(result.disclaimer)
  await see(p,result.disclaimer)
  await layout(p,'patient')
  return p
}

async function hospital(browser) {
  const p = await login(browser,'hospital')
  await restricted(p,'doctor')
  await see(p,'Day Eight Clinic')
  step('doctor availability and capacity')
  await button(p,'Available').click()
  await button(p,'Paused').click()
  await button(p,'Available').waitFor()
  await p.locator('input[type=number]').first().fill('15')
  await button(p,'Update Bed Capacity').click()
  await see(p,/capacity updated/)
  step('services')
  await p.getByPlaceholder(/Service name/).fill('Test Service')
  await p.getByPlaceholder(/Department/).fill('OPD')
  await button(p,'Add Hospital Service').click()
  await button(p,'Active').click()
  await button(p,'Disabled').click()
  await button(p,'Active').waitFor()
  step('hospital queue by date')
  await p.locator('input[type=date]').fill(date)
  await see(p,/Queue test/)
  await see(p,'WAITING')
  await layout(p,'hospital')
  return p
}

async function doctor(browser) {
  const p = await login(browser,'doctor')
  await restricted(p,'hospital')
  step('queue and status')
  await p.locator('input[type=date]').first().fill(date)
  const row = p.getByText(/Queue test/).locator('../..')
  const absent = p.getByText(/Absent test/).locator('../..')
  await button(absent,'No Show').click()
  await see(p,/Absent test .*NO_SHOW/)
  assert.equal(await button(p,'Start').count(),1)
  await button(row,'Start').click()
  await see(p,/Queue test .*IN_CONSULTATION/)
  await button(row,'Consult Patient').click()
  await see(p,'Test Patient')
  await layout(p,'doctor')
  await button(p,'Close Workspace').click()
  await button(row,'Complete').click()
  await see(p,/Queue test .*COMPLETED/)
  assert.equal(await button(p,'Start').count(),0)
  await logout(p)
}

async function governance(browser) {
  const p = await login(browser,'admin')
  await restricted(p,'patient')
  step('hospital directory and audit')
  await see(p,'Day Eight Clinic')
  await see(p,/Beds: 15/)
  await see(p,/fixture_view/)
  await layout(p,'admin')
  await p.locator('main select').first().selectOption('SYSTEM_ADMIN')
  await see(p,email('admin'))
  await layout(p,'admin-directory',false)
  await p.locator('main select').last().selectOption('UPDATE')
  await see(p,/No audit events logged for action UPDATE|UPDATE .*#/i)
  await p.locator('main select').first().selectOption('DOCTOR')
  await see(p,email('doctor'))
  step('user verification and suspension')
  const review = action => button(p, localAccounts ? new RegExp('Admin review .* ' + action + '$') : action)
  await review('Verify').click()
  await review('Unverify').click()
  await review('Verify').waitFor()
  const session = day9 && await api('auth/login',{identifier:email('doctor'),password},null,200)
  await button(p,'Deactivate').click()
  if (session) {
    await button(p,'Activate').waitFor()
    await api('auth/me',null,session.accessToken,401)
    await api('auth/login',{identifier:email('doctor'),password},null,401)
  }
  await button(p,'Activate').click()
  await button(p,'Deactivate').waitFor()
  await logout(p)
}

async function run() {
  fs.mkdirSync(output,{recursive:true})
  const browser = await chromium.launch({
    channel:process.env.E2E_CHANNEL || 'chrome',
    headless:process.env.E2E_VISIBLE !== '1',
    env:Object.fromEntries(Object.entries(process.env).filter(([name])=>!/PASSWORD|TOKEN|SECRET|KEY/i.test(name)))
  })
  console.log('Browser',browser.version())
  try {
    await fixtures()
    const p = await patient(browser)
    const h = await hospital(browser)
    await doctor(browser)
    step('completion reflected in patient and hospital views')
    await p.reload()
    await see(p,'COMPLETED')
    await h.reload()
    await h.locator('input[type=date]').fill(date)
    await see(h,'COMPLETED')
    await logout(h)
    await logout(p)
    await governance(browser)
    if (day10) {
      const expired = await login(browser,'patient')
      step('expired session on reload with simulated client clock')
      await expired.clock.setFixedTime(new Date(Date.now()+2*86400000))
      await expired.reload()
      await expired.waitForURL(origin+'/login',{timeout:10000})
      await expired.close()
    }
    if (day9 && !day10) await day9.verify({api, origin, email, password, date, step})
    step('browser errors and layout checks')
    assert.equal(problems.size,0,[...problems].join(', '))
    console.log('PASS four-role workflow,',checks.length,'layout checks')
  } catch(e) {
    if (localAccounts) {
      console.error('Failed at', stage, e.name, e.stack.match(/(?:local-accounts|day8)\.cjs:\d+/g))
      process.exitCode=1
      return
    }
    console.error('Failed at',stage,e.name,e.message.split('\n')[0].replace(password,'[hidden]').replace(/\S+@example\.test/g,'[email]'))
    console.error(e.stack.split('\n').filter(l=>l.includes('day8.cjs:')).slice(0,3))
    for(const c of browser.contexts()) for(const p of c.pages()) {
      const errors = await p.locator('.text-red-700,[role=alert]').allInnerTexts()
      console.error(new URL(p.url()).pathname,errors.map(x=>x.replace(/\S+@example\.test/g,'[email]')))
    }
    process.exitCode=1
  } finally {
    try {
      await browser.close()
    } finally {
      if (seeded) cleanup()
    }
  }
}
module.exports={fixtures,api,origin,date,email,password,cleanup,sql}
if (require.main === module) run().catch(e=>{ console.error('Runner failed', e.name, e.code); process.exitCode=1 })
