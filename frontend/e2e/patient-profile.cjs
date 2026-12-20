// Only run against the disposable local cluster on 15439 and mock backend on 18084.
// All browser API calls are routed away from the original application.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const { chromium } = require('playwright')
const bcrypt = require('bcryptjs')
const api = 'http://127.0.0.1:18084/api/v1'
const profile = '/patients/me/profile'
const password = randomBytes(20).toString('hex') + 'Aa!'
const suffix = randomBytes(4).toString('hex')
const email = n => 'fixture' + n + suffix + '@example.test'
const sql = input => execFileSync(process.env.PSQL, ['-X','-w','-h','127.0.0.1','-p','15439',
  '-U','postgres','-d','mediqueue_db','-Atq','-v','ON_ERROR_STOP=1'], {input, encoding:'utf8', stdio:'pipe'}).trim()
let stage = 'prepare synthetic records'

async function call(path, token, status, body, method = body ? 'PUT' : 'GET') {
  const res = await fetch(api + path, {method, headers:{'Content-Type':'application/json',
    ...(token && { Authorization:'Bearer ' + token })}, body: JSON.stringify(body), redirect:'error'})
  assert.equal(res.status, status, method + ' ' + path + ' returned ' + res.status + ', expected ' + status)
  if (status === 200 && path === profile) assert.match(res.headers.get('cache-control'), /no-store/)
  return res.json().catch(() => null)
}
async function login(n) {
  return (await call('/auth/login', null, 200, {identifier:email(n),password}, 'POST')).accessToken
}
async function run() {
  assert.equal(sql('select inet_server_port()'), '15439')
  const hash = bcrypt.hashSync(password, 10)
  const number = String(Math.floor(Math.random()*1e7)).padStart(7,'0')
  for (const n of [1,2,3,4]) {
    sql("insert into users(email,phone,password_hash,role,email_verified_at) values ('"+email(n)+"','+911"+n+number+"','"+hash+"','"+(n===3?'DOCTOR':'PATIENT')+"',"+(n===4?'null':'now()')+");")
    if(n!==3) sql("insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender) select id,'MID-"+suffix+"-"+n+"','Test Patient','2000-01-01','OTHER' from users where email='"+email(n)+"';")
  }
  stage = 'ownership and validation'
  const token = await login(1)
  const other = await login(2)
  const mine = await call(profile, token, 200)
  const data = {details:{fullName:'Test Patient',bloodGroup:'O_POSITIVE'},dateOfBirth:'2000-01-01',gender:'OTHER',phone:mine.phone}
  await call(profile, null, 401)
  await call(profile, await login(3), 403)
  await call(profile, await login(4), 403)
  await call('/patients/'+mine.patient.id, other, 403)
  await call('/patients/'+mine.patient.id, other, 403, data.details)
  for(const invalid of [{email:email(2)},{madeasiHealthId:'MID-FAKE'},{userId:2},{dateOfBirth:'2999-11-11'},
    {details:{fullName:'  '}},{phone:'invalid'},{currentMedications:'a'.repeat(2001)},
    {photo:'data:image/png;base64,YWJj'},{photo:'data:image/svg+xml;base64,YWJj'},
    {photo:'data:image/jpeg;base64,' + 'A'.repeat(1398112)}]) {
    await call(profile, token, 400, {...data,...invalid})
  }
  await call(profile, token, 409, {...data,phone:(await call(profile,other,200)).phone})
  console.log('PASS ownership, protected fields, validation and image rejection')
  stage = 'browser load'
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    const page = await browser.newPage({viewport:{width:1366,height:850}})
    page.setDefaultTimeout(12000)
    await page.route('**/*',async route=>{
      const url = new URL(route.request().url())
      if(url.origin !== 'http://localhost:5173') return route.abort()
      if(!url.pathname.startsWith('/api/')) return route.continue()
      const response=await route.fetch({url:'http://127.0.0.1:18084'+url.pathname+url.search,maxRedirects:0})
      return route.fulfill({response})
    })
    await page.goto('http://localhost:5173/login',{waitUntil:'domcontentloaded'})
    const open = async jwt => {
      await page.evaluate(t=>sessionStorage.setItem('madeasi_auth_token',t),jwt)
      await page.goto('http://localhost:5173/profile',{waitUntil:'domcontentloaded'})
      await page.getByRole('button',{name:'Edit profile'}).waitFor()
    }
    await open(token)
    const click = name => page.getByRole('button',{name,exact:true}).click()
    const field = key => page.locator('[name="'+key+'"]')
    const fit = async () => assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const save = async () => {
      await click('Save changes')
      await page.getByText('Profile saved successfully.').waitFor()
    }
    await fit()
    assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'56')
    stage = 'cancel, mobile editing and photo upload'
    await click('Edit profile')
    await field('fullName').fill('Cancelled Edit')
    await click('Cancel')
    await page.getByRole('heading',{name:'Test Patient'}).waitFor()
    await page.setViewportSize({width:375,height:812})
    await click('Edit profile')
    await fit()
    assert.equal(await field('email').count(),0)
    const updated = {fullName:'Sample Patient',phone:'+9121'+number,dateOfBirth:'1992-03-04',address:'Synthetic Avenue',
      emergencyContactName:'Sample Contact',emergencyContactPhone:'+9131'+number,emergencyRelationship:'Friend',
      allergiesSummary:'Synthetic allergy',chronicConditions:'Synthetic condition',currentMedications:'Synthetic medicine'}
    for(const [key,value] of Object.entries(updated)) await field(key).fill(value)
    await field('gender').selectOption('FEMALE')
    await field('bloodGroup').selectOption('B_NEGATIVE')
    const upload = async type => {
      const encoded=await page.evaluate(mime=>{
        const c=document.createElement('canvas')
        c.width=c.height=48
        const g=c.getContext('2d')
        g.fillStyle=mime==='image/png'?'teal':'blue'
        g.fillRect(0,0,48,48)
        return c.toDataURL(mime).split(',')[1]
      },type)
      await page.locator('input[type=file]').setInputFiles({name:'sample.'+type.split('/')[1],mimeType:type,buffer:Buffer.from(encoded,'base64')})
    }
    await upload('image/png')
    await page.getByText('Remove photo').waitFor()
    await save()
    await fit()
    assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'100')
    const saved=await call(profile,token,200)
    assert.ok(saved.photo.startsWith('/9j/'))
    assert.equal(saved.patient.madeasiHealthId,mine.patient.madeasiHealthId)
    assert.equal(saved.email,mine.email)
    for(const [key,value] of Object.entries({...updated,gender:'FEMALE',bloodGroup:'B_NEGATIVE'})) assert.equal(saved[key]??saved.patient[key],value)
    assert.equal((await call(profile,other,200)).photo,null)
    assert.equal(sql("select count(*) from patient_profile_details where patient_id="+mine.patient.id+" and current_medications='Synthetic medicine' and photo_jpeg is not null"),'1')
    console.log('PASS desktop/mobile, cancel, save, completion, private PostgreSQL persistence')
    stage='sign out, re-login, replace and remove'
    await page.locator('summary').filter({hasText:'Account details'}).click()
    await page.locator('details').getByRole('button',{name:'Sign Out'}).click()
    await page.waitForURL('**/login*')
    const fresh=await login(1)
    await open(fresh)
    await page.getByText('Synthetic medicine').waitFor()
    await page.locator('img[alt="Patient profile"]').waitFor()
    await click('Edit profile')
    await upload('image/jpeg')
    await save()
    const changed=await call(profile,fresh,200)
    assert.ok(changed.photo && changed.photo!==saved.photo)
    await click('Edit profile')
    await click('Remove photo')
    await save()
    await page.reload()
    await page.getByText('Synthetic medicine').waitFor()
    assert.equal((await call(profile,fresh,200)).photo,null)
    console.log('PASS sign out/in, replacement, removal and reload')
  } finally {await browser.close()}
}
run().catch(err=>{
  console.error('Failed at',stage,err.name,err.message.split('\n')[0].slice(0,120),err.stack.split('\n').find(l=>l.includes('patient-profile.cjs:')))
  process.exitCode=1
})
