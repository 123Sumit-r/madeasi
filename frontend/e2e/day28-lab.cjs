// Requires an isolated, schema-only QA database with pgcrypto, mock mail and the local profile.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { randomBytes, randomInt } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const { chromium } = require('playwright')
const fs = require('node:fs')

const db = process.env.RECEPTION_QA_DB
assert.match(db || '', /^madeasi_(?:reception|records)_qa_[0-9]+$/)
const port = Number(process.env.QA_BACKEND_PORT || 18127)
const base = `http://127.0.0.1:${port}/api/v1`

const sql = (input) =>
  execFileSync(
    'C:/Program Files/PostgreSQL/17/bin/psql.exe',
    ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-U', 'postgres', '-d', db],
    { input, encoding: 'utf8', env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD } }
  ).trim()

const key = randomBytes(7).toString('hex')
const password = randomBytes(24).toString('hex')
const phone = () => String(randomInt(7000000000, 9999999999))
const patPhone = phone()
const relPhone = phone()
const email = (role) => `${role}${key}@example.test`
const user = (name, role, number = phone()) =>
  Number(
    sql(`insert into users(email,phone,role,is_verified,email_verified_at,password_hash)
      values('${email(name)}','${number}','${role}',true,now(),crypt('${password}',gen_salt('bf',10))) returning id`)
  )

async function api(token, path, body, status = 200, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.headers.get('content-type')?.includes('application/pdf')) {
    assert.equal(response.status, status)
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), '%PDF-')
    return
  }
  const text = await response.text()
  if (![status].flat().includes(response.status)) {
    throw Error(`${path} HTTP ${response.status}: ${text}`)
  }
  return text ? JSON.parse(text) : null
}

async function run() {
  const ownerId = user('owner', 'HOSPITAL_ADMIN')
  const h = Number(
    sql(`insert into hospitals(admin_user_id,registration_number,name,hospital_type,phone,address_line,city,state,pincode,
      is_verified,application_status,status_at,submitted_at) values(${ownerId},'REC${key}','Carewell Medical ${key}','CLINIC','${phone()}',
      'Sector 18','Noida','UP','201301',true,'APPROVED',now(),now()) returning id`)
  )
  const du1 = user('doctor1', 'DOCTOR')
  const du2 = user('doctor2', 'DOCTOR')
  const pu = user('patient', 'PATIENT', patPhone)
  const ru = user('relative', 'PATIENT', relPhone)

  const pid = Number(
    sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender,blood_group,allergies_summary,chronic_conditions)
      values(${pu},'MID-PAT-${key}','Synthetic Self Patient','1990-06-15','MALE','O+','Synthetic dust allergy','Mild Migraine') returning id`)
  )
  const rid = Number(
    sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender,blood_group)
      values(${ru},'MID-REL-${key}','Synthetic Family Member','1962-03-20','FEMALE','B+') returning id`)
  )

  const addDoctor = (uid, suffix, name) =>
    Number(
      sql(`insert into doctor_applications(user_id,full_name,status,authority,registration,registered_year)
        values(${uid},'${name}','APPROVED','NMC','NMC-${suffix}',2015);
        insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification)
        values(${uid},${h},'LIC-${suffix}','${name}','Internal Medicine','OPD','MBBS, MD') returning id`)
    )

  const d1 = addDoctor(du1, `D1-${key}`, 'Synthetic Primary Doctor')
  const d2 = addDoctor(du2, `D2-${key}`, 'Synthetic Alternate Doctor')
  const schedule = {
    revision: 1,
    types: ['REGULAR_OPD', 'FOLLOW_UP'],
    dates: [],
    week: Array.from({ length: 7 }, (_, i) => ({
      day: i + 1,
      hours: { start: '00:00', end: '23:59', minutes: 10, breaks: [] },
    })),
  }
  sql(`insert into doctor_profile_details(doctor_id,schedule) values(${d1},'${JSON.stringify(schedule)}'),(${d2},'${JSON.stringify(schedule)}')`)

  const adminToken = (await api(null, '/auth/login', { identifier: email('owner'), password })).accessToken
  const admin='/lab/admin/'+h
  const settings={name:'North Diagnostic Centre',location:'Level 1 · Wing B',hours:'08:00 – 20:00',contact:phone(),active:true}
  await api(adminToken,admin,settings,200,'PUT')
  const create=async role=>api(adminToken,admin+'/staff',{fullName:'Synthetic '+role,email:email(role),phone:phone()})
  const technician=await create('author')
  const verifier=await create('verifier')
  const grant={active:true,canVerify:true,qualification:'Synthetic qualification QA',checked:true}
  await api(adminToken,admin+'/staff/'+verifier.id,{...grant,checked:false},400,'PUT')
  await api(adminToken,admin+'/staff/'+verifier.id,grant,200,'PUT')
  const login=async (role,temp)=> (await api(null,'/auth/login',{identifier:email(role),password:temp || password,newPassword:temp?password:undefined})).accessToken
  await api(null,'/auth/login',{identifier:email('author'),password:technician.temporaryPassword},400)
  let tech=await login('author',technician.temporaryPassword)
  const verify=await login('verifier',verifier.temporaryPassword)
  await api(adminToken,admin+'/staff/'+technician.id,{active:false,canVerify:false,checked:false},200,'PUT')
  await api(tech,'/lab/queue',undefined,401)
  await api(adminToken,admin+'/staff/'+technician.id,{active:true,canVerify:false,checked:false},200,'PUT')
  await api(tech,'/lab/queue',undefined,401)
  tech=await login('author')
  await api(tech,'/reception',undefined,403)
  await api(adminToken,admin,{...settings,active:false},200,'PUT')
  await api(tech,'/lab/queue',undefined,403)
  await api(adminToken,admin,settings,200,'PUT')
  const catalog=(name,sample,minutes)=>api(adminToken,admin+'/catalog',{name,sample,minutes,active:true,
    category:sample?'Pathology':'Imaging',preparation:'Synthetic preparation instructions'})
  const blood=await catalog('Synthetic blood panel',true,360)
  const image=await catalog('Synthetic scan',false,4320)
  await catalog('Optional check',true,240)
  const doc=await login('doctor1')
  const outsider=user('external','HOSPITAL_ADMIN')
  const other=Number(sql(`insert into hospitals(admin_user_id,registration_number,name,hospital_type,phone,address_line,city,state,pincode,
      is_verified,application_status,status_at,submitted_at) values(${outsider},'ALT${key}','Other Hospital ${key}','CLINIC','${phone()}',
      'Sector 18','Noida','UP','201301',true,'APPROVED',now(),now()) returning id`))
  const otherAdmin=await login('external')
  await api(otherAdmin,admin,undefined,403)
  await api(otherAdmin,'/lab/admin/'+other,settings,200,'PUT')
  const outside=await api(otherAdmin,'/lab/admin/'+other+'/staff',{fullName:'Outside technician',email:email('outside'),phone:phone()})
  const otherTech=await login('outside',outside.temporaryPassword)
  console.log('PASS staff creation, first login, suspension, token revocation, reactivation, lab activation, catalog and tenant checks')
  const deskCreated = await api(
    adminToken,
    `/hospital-admin/${h}/receptionists`,
    { fullName: 'Desk Staff', phone: phone(), email: email('desk') },
    201
  )
  const deskToken = (
    await api(null, '/auth/login', {
      identifier: email('desk'),
      password: deskCreated.temporaryPassword,
      newPassword: password,
    })
  ).accessToken

  const patToken = (await api(null, '/auth/login', { identifier: email('patient'), password })).accessToken
  const relToken = (await api(null, '/auth/login', { identifier: email('relative'), password })).accessToken
  const today = (await api(deskToken, '/reception')).date
  const slots1 = (await api(deskToken, `/reception/doctors/${d1}/slots`)).times.slice(-6)

  // Link adult relative & keep consent FALSE initially to test Day 27 family record isolation
  const famLink = await api(patToken, '/family-members/link', {
    healthId: `MID-REL-${key}`,
    dateOfBirth: '1962-03-20',
    phone: relPhone,
    relationship: 'Mother',
  }, 201)
  await api(relToken, `/family-members/${famLink.linkId}/respond?approve=true`, undefined, 204, 'PATCH')

  // Seed initial appointment for self patient & verify check-in + Call Next
  const initAppt = await api(
    patToken,
    '/appointments',
    {
      patientId: pid,
      doctorId: d1,
      hospitalId: h,
      appointmentDate: today,
      slotTime: slots1[0],
      chiefComplaint: 'Elevated blood pressure readings',
    },
    201
  )
  await api(deskToken, '/reception/verify', { id: initAppt.id, phone: patPhone })
  await api(deskToken, '/reception/check-in', {
    booking: { id: initAppt.id, phone: patPhone },
    patientId: pid,
    verified: true,
  })
  await api(deskToken, `/reception/doctors/${d1}/next`, {})

  const { preview } = await import('vite')
  const server = await preview({
    root: require('node:path').resolve(__dirname, '..'),
    configFile: false,
    preview: {
      port: 5173,
      strictPort: true,
      host: '127.0.0.1',
      proxy: { '/api': { target: `http://127.0.0.1:${port}`, ws: true, changeOrigin: true } },
    },
  })
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const folder = 'docs/day-28/'
  fs.mkdirSync(folder, { recursive: true })
  const shot = async (page, name) => {
    await page.evaluate(() => document.fonts.ready)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow ${name}`)
    const recordsOnly=name.startsWith('records-')
    const target=recordsOnly?page.locator('#my-health-records'):page
    await target.screenshot({
      path: `${folder}${name}.png`,
      ...(recordsOnly?{}:{fullPage:true}),
      animations: 'disabled',
      style: 'header.sticky{position:static!important}',
    })
  }

  try {
    const docPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    const patPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    const deskPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    for (const p of [docPage, patPage, deskPage]) {
      p.setDefaultTimeout(20000)
      p.on('response', r=>{if(r.status()>=400) console.log('UI HTTP',r.status(),new URL(r.url()).pathname)})
      p.on('pageerror', (e) => { throw new Error(`Page error: ${e.message}`) })
    }
    const signIn = async (page, role) => {
      await page.goto('http://127.0.0.1:5173/login')
      await page.locator('#login-identifier').fill(email(role))
      await page.locator('#login-password').fill(password)
      await page.locator('button[type=submit]').click()
    }

    await Promise.all([signIn(docPage, 'doctor1'), signIn(patPage, 'patient'), signIn(deskPage, 'desk')])

    // 1. Doctor records diagnosis + prescription + Follow-up recommendation (Yes, 7 days, reason)
    await docPage.getByRole('heading', { name: /Synthetic Self Patient/ }).waitFor()
    await docPage.locator('[name=symptoms]').fill('Morning headache and dizziness')
    await docPage.locator('[name=observations]').fill('BP 146/92 mmHg, HR 78 bpm')
    await docPage.locator('[name=diagnosis]').fill('Stage 1 Essential Hypertension')
    await docPage.locator('[name=advice]').fill('Low-sodium diet and daily BP log')
    await docPage.getByRole('button', { name: 'Create prescription' }).click()
    await docPage.getByRole('button', { name: 'Add medicine' }).click()
    await docPage.locator('[name=rx-0-name]').fill('Synthetic Antihypertensive')
    await docPage.locator('[name=rx-0-strength]').fill('5 mg')
    await docPage.locator('[name=rx-0-form]').fill('Tablet')
    await docPage.locator('[name=rx-0-dose]').fill('1 tablet')
    await docPage.locator('[name=rx-0-frequency]').fill('Once daily')
    await docPage.locator('[name=rx-0-duration]').fill('7')
    await docPage.locator('[name=rx-0-unit]').selectOption('days')

    await docPage.getByText(/Recommend Diagnostic Tests/).click()
    for (const name of ['Synthetic blood panel','Synthetic scan','Optional check']) await docPage.getByLabel(new RegExp(name)).check()
    await docPage.getByLabel('Clinical reason').fill('Synthetic investigation')
    await docPage.getByLabel('After lab reports available').check()
    await docPage.getByLabel('Require Optional check').uncheck()
    await docPage.getByLabel('Reason for review').fill('Review findings')
    await shot(docPage,'doctor-orders')
    await docPage.getByRole('button',{name:'Complete Consultation'}).click()
    await docPage.getByRole('heading',{name:'Waiting for Next Patient'}).waitFor()
    const appointment=initAppt.id
    await deskPage.locator('[data-visit="'+appointment+'"]').getByText(/Tests recommended/).waitFor()
    assert.equal(sql(`select count(*) from notifications where notification_type='CONSULTATION_COMPLETED' and appointment_id=${appointment}`),'1')
    await api(deskToken,'/reception/'+appointment+'/depart',{})
    await api(doc,'/consultations/'+appointment+'/complete?revision=1',{},400)
    assert.equal(sql('select count(*) from lab_requests where appointment_id='+appointment),'1')
    const follow=()=>sql('select status from follow_up_recommendations where original_appointment_id='+appointment)
    const fuId=Number(sql('select id from follow_up_recommendations where original_appointment_id='+appointment))
    assert.equal(follow(),'WAITING_FOR_REPORT')
    const records=()=>api(patToken,'/lab/records')
    const tests=await records()
    assert.equal(tests.length,3)
    assert.ok(tests.every(t=>t.patient_id===pid && t.health_id==='MID-PAT-'+key && t.code===tests[0].code))
    const [a,b,c]=tests
    assert.equal((await api(tech,'/lab/queue/search',{phone:patPhone})).tests.length,3)
    assert.equal((await api(otherTech,'/lab/queue')).tests.length,0)
    const act=(token,id,action,extra={},status=200)=>api(token,'/lab/tests/'+id,{action,verified:false,...extra},status)
    const register=t=>act(tech,t.id,'REGISTERED',{verified:true,healthId:t.health_id})
    await act(otherTech,a.id,'REGISTERED',{},403)
    await act(tech,a.id,'REGISTERED',{verified:true,healthId:'different'},400)
    await register(a)
    await act(tech,a.id,'IN_PROGRESS',{},400)
    await act(tech,a.id,'SAMPLE_COLLECTED')
    await act(tech,a.id,'IN_PROGRESS')
    await register(b)
    await act(tech,b.id,'SAMPLE_COLLECTED',{},400)
    await act(tech,b.id,'IN_PROGRESS')
    const queue=async id=>(await api(tech,'/lab/queue')).tests.find(t=>t.id===id)
    assert.ok(Date.parse((await queue(b.id)).expected_at)>Date.now()+2*86400000)
    const draft=async(t,prior)=>{
      await act(tech,t.id,'DRAFT',{observations:[{parameter:'Marker A',value:'Synthetic value',unit:'units',reference:'QA only'},
          {parameter:'Marker B',value:'Synthetic finding'}],reportId:prior,reason:prior?'Correction requested':null,remarks:'Synthetic QA observations'})
      return (await queue(t.id)).report_id
    }
    const report=await draft(a)
    const route='/lab/reports/'+report
    for(const token of [patToken,relToken,otherTech,adminToken,deskToken,doc]) {
      await api(token,route,undefined,403)
      await api(token,route+'/download',undefined,403)
    }
    const attach=async(bytes,name,type,status)=>{
      const form=new FormData()
      form.append('file',new Blob([bytes],{type}),name)
      const result=await fetch(base+'/lab/tests/'+a.id+'/reports/'+report+'/files',{method:'POST',headers:{Authorization:'Bearer '+tech},body:form})
      assert.equal(result.status,status,await result.text())
    }
    await attach('garbage','bad.pdf','application/pdf',400)
    await attach('garbage','bad.png','image/png',400)
    await attach(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'),'qa.png','image/png',200)
    const staticPage=await browser.newPage()
    await staticPage.setContent('<h1>Static synthetic report</h1>')
    await attach(await staticPage.pdf(),'qa.pdf','application/pdf',200)
    const submit=(t,reportId)=>act(tech,t.id,'SUBMIT',{reportId})
    const check=(t,reportId)=>act(verify,t.id,'VERIFY',{reportId})
    const release=(t,reportId)=>act(verify,t.id,'RELEASE',{reportId})
    await submit(a,report)
    await act(tech,a.id,'VERIFY',{reportId:report},403)
    await act(verify,a.id,'RETURN',{reportId:report,reason:'Check sample metadata'})
    await draft(a,report)
    await submit(a,report)
    await check(a,report)
    await api(patToken,route,undefined,403)
    await release(a,report)
    await act(verify,a.id,'RELEASE',{reportId:report},400)
    const releases=async token=>(await api(token,'/patients/me/emergency-updates')).notices
      .filter(n=>n.appointmentId===appointment && n.notificationType==='LAB_RELEASED')
    assert.equal((await releases(patToken)).length,1)
    assert.equal((await releases(relToken)).length,0)
    await patPage.getByText('Verified report available',{exact:true}).first().waitFor()
    console.log('PASS released lab notice reaches the open patient dashboard once and stays private')
    assert.equal((await records())[0].reports.length,1)
    assert.equal(follow(),'WAITING_FOR_REPORT')
    const files=(await api(patToken,route)).files
    assert.equal(files.length,2)
    for (const file of files) {
      const path=route+'/download?file='+file.id
      await api(relToken,path,undefined,403)
      const result=await fetch(base+path,{headers:{Authorization:'Bearer '+patToken}})
      assert.equal(result.headers.get('content-type'),file.mime)
      assert.ok((await result.arrayBuffer()).byteLength>0)
    }
    await api(patToken,route+'/download')
    console.log('PASS consultation, patient identity, transitions, attachments, review, verification, release, partial readiness and access checks')
    sql(`update lab_tests set expected_at=now()-interval '1 hour' where id=${b.id}`)
    for(let i=0;i<40 && !(await queue(b.id)).delayed;i++) await delay(1000)
    assert.ok((await queue(b.id)).delayed)
    await act(tech,b.id,'ESTIMATE',{minutes:120,reason:'Equipment delay'})
    assert.equal(sql(`select count(*) from notifications where user_id=${pu} and notification_type='LAB_DELAY'`),'1')
    assert.equal(sql('select count(*) from follow_up_reminders where follow_up_id='+fuId),'0')
    const adminPage=await browser.newPage({viewport:{width:1280,height:920}})
    await signIn(adminPage,'owner')
    await adminPage.getByText('Laboratory Management').click()
    await adminPage.getByRole('button',{name:'Edit test'}).first().waitFor()
    await shot(adminPage,'admin-lab')
    await adminPage.close()
    const labPage=await browser.newPage({viewport:{width:1280,height:880}})
    await signIn(labPage,'author')
    await labPage.getByText('Diagnostic requests',{exact:false}).first().waitFor()
    await shot(labPage,'laboratory-desktop')
    await patPage.reload()
    const hr=patPage.locator('#my-health-records')
    const labs=()=>hr.getByRole('tab',{name:'Lab Reports'}).click()
    await labs()
    await hr.getByText(/1 of 2 required reports/).first().waitFor()
    await hr.getByText(/Revised estimate/).waitFor()
    await shot(patPage,'records-waiting')
    assert.equal(await hr.getByText('Book Follow-up').count(),0)
    const item=labPage.locator('article').filter({hasText:'Synthetic scan'})
    await item.getByRole('button',{name:'Manage test'}).click()
    await item.locator('[name=parameter0]').fill('Synthetic marker')
    await item.locator('[name=value0]').fill('QA observation')
    await item.getByRole('button',{name:'Save draft'}).click()
    await item.getByRole('button',{name:'Submit for verification'}).click()
    await item.getByText(/Report v1 · Submitted/).waitFor()
    const verifierPage=await browser.newPage({viewport:{width:1280,height:920}})
    await signIn(verifierPage,'verifier')
    const pendingReview=verifierPage.locator('article').filter({hasText:'Synthetic scan'})
    await pendingReview.getByRole('button',{name:'Manage test'}).click()
    await pendingReview.getByText('QA observation').waitFor()
    await shot(verifierPage,'verification-desktop')
    await pendingReview.getByRole('button',{name:'Verify report'}).click()
    await pendingReview.getByRole('button',{name:'Release report'}).click()
    await pendingReview.getByText(/Report v1 · Released/).waitFor()
    await verifierPage.close()
    await item.getByRole('button',{name:'Close',exact:true}).click()
    assert.equal(follow(),'RECOMMENDED')
    const revision=await draft(a,report)
    assert.equal((await records())[0].reports.length,1)
    await submit(a,revision)
    await check(a,revision)
    await release(a,revision)
    assert.equal((await records())[0].reports.length,2)
    assert.equal(sql(`select count(*) from notifications where user_id=${pu} and notification_type='FOLLOW_UP_READY'`),'1')
    await act(tech,c.id,'CANCEL',{reason:'No longer needed'})
    await patPage.reload()
    await labs()
    await hr.getByRole('button',{name:'View Report'}).first().click()
    await hr.getByText('Synthetic value').waitFor()
    assert.equal(await hr.getByRole('tab').count(),5)
    await hr.getByRole('tab',{name:'My Prescriptions'}).click()
    await hr.getByText('Synthetic Antihypertensive').first().waitFor()
    await labs()
    await hr.getByRole('button',{name:'View Report'}).first().click()
    await hr.getByText('Synthetic value').waitFor()
    const downloaded=patPage.waitForEvent('download')
    await hr.getByRole('button',{name:'Download PDF'}).first().click()
    assert.equal(await (await downloaded).failure(),null)
    for (const [width,height,device] of [[1280,920,'desktop'],[820,1024,'tablet'],[390,844,'mobile']]) {
      await patPage.setViewportSize({width,height})
      await labPage.setViewportSize({width,height})
      await shot(labPage,'laboratory-'+device)
      await shot(patPage,'records-'+device)
    }
    await patPage.setViewportSize({width:1280,height:920})
    console.log('PASS delay, revised estimate, readiness, optional test, revision, Lab Reports download and responsive screens')
    await hr.getByRole('button',{name:'Book Follow-up'}).first().click()
    await patPage.waitForURL(`**/doctors/${d1}`)
    await patPage.getByText(`Follow-up Visit · Recommendation #${fuId}`).waitFor()
    await patPage.locator('fieldset button[aria-pressed]').nth(2).click()
    await shot(patPage, 'booking-followup-prefilled-desktop')
    // Switch to Today so the patient can immediately arrive at reception for live check-in & follow-up consultation
    await patPage.getByRole('button', { name: 'Today', exact: true }).click()
    await patPage.locator('fieldset button[aria-pressed]').last().click()

    const fuBookResp = patPage.waitForResponse((r) => r.url().endsWith('/v1/appointments') && r.request().method() === 'POST')
    await patPage.getByRole('button', { name: 'Confirm Appointment' }).click()
    const fuBooked = await (await fuBookResp).json()
    assert.equal(fuBooked.followUpId, fuId)
    assert.match(fuBooked.queueToken,/^T-\d+$/)
    assert.equal(fuBooked.checkedInAt,null)
    assert.equal(fuBooked.visitType, 'FOLLOW_UP')
    assert.equal(sql(`select status from follow_up_recommendations where id=${fuId}`), 'BOOKED')

    // 5. Receptionist sees Follow-up Visit badge, verifies, checks in, and calls next
    await deskPage.reload()
    await deskPage.locator(`[data-visit="${fuBooked.id}"]`).getByText('Follow-up Visit').waitFor()
    await shot(deskPage, 'reception-followup-badge-desktop')

    await api(deskToken, '/reception/verify', { id: fuBooked.id, phone: patPhone })
    await api(deskToken, '/reception/check-in', { booking: { id: fuBooked.id, phone: patPhone }, patientId: pid, verified: true })
    await deskPage.locator('article', { hasText: 'Synthetic Primary Doctor' }).getByRole('button', { name: 'Call next', exact: true }).click()

    // 6. Doctor sees Follow-up Visit indicator & Previous Consultation reference -> completes checkup -> Follow-up becomes COMPLETED!
    await docPage.getByText('Follow-up Visit').first().waitFor()
    await docPage.getByText(`Previous Consultation #${initAppt.id}`).waitFor()
    await api(doc,route+'?visit='+fuBooked.id,undefined,403)
    await api(patToken,'/consultations/'+fuBooked.id+'/consent?grant=true',{})
    await api(doc,route+'?visit='+fuBooked.id)
    await docPage.getByText('Authorized Medical History').click()
    await docPage.getByRole('button',{name:'View Report',exact:true}).first().click()
    await docPage.getByText('Synthetic value').first().waitFor()
    await docPage.locator('[name=interpretation]').fill('Discussed synthetic observations')
    await docPage.getByRole('button',{name:'Load Authorized History'}).click()
    await docPage.getByText('Stage 1 Essential Hypertension',{exact:false}).first().waitFor({state:'attached'})
    await shot(docPage,'doctor-review')


    await docPage.locator('[name=diagnosis]').fill('Blood pressure improved cleanly')
    await docPage.locator('[name=advice]').fill('Continue current care plan')
    await docPage.getByRole('button', { name: 'Complete Consultation' }).click()
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()
    await api(deskToken, `/reception/${fuBooked.id}/depart`, {})

    assert.equal(sql(`select status from follow_up_recommendations where id=${fuId}`), 'COMPLETED')
    assert.equal(sql(`select count(*) from health_records where patient_id=${pid}`), '2', 'Both original and follow-up records preserved')

    // Confirm COMPLETED follow-up cannot receive spurious overdue reminders
    assert.equal(sql(`select count(*) from follow_up_reminders where follow_up_id=${fuId} and reminder_kind='OVERDUE'`), '0')

    assert.equal(sql('select count(*) from prescription_versions where appointment_id='+appointment),'1')
    assert.equal(sql('select count(*) from lab_reports where test_id='+a.id),'2')
    assert.equal(sql("select count(*) from consultation_sessions where summary->>'interpretation'='Discussed synthetic observations' and appointment_id="+fuBooked.id),'1')
    await api(doc,route+'?visit='+fuBooked.id,undefined,400)
    const doc2=await login('doctor2')
    const familyPath='/lab/records?link='+famLink.linkId
    const familyBooking={patientId:rid,healthId:'MID-REL-'+key,doctorId:d2,hospitalId:h,date:today,type:'REGULAR_OPD',complaint:'Synthetic family visit'}
    async function familyOrder(slot,required) {
      const {id}=await api(patToken,'/appointments/family',{...familyBooking,slot})
      await api(deskToken,'/reception/verify',{id,phone:relPhone})
      await api(deskToken,'/reception/check-in',{booking:{id,phone:relPhone},patientId:rid,verified:true})
      await api(deskToken,'/reception/doctors/'+d2+'/next',{})
      await api(doc2,'/consultations/'+id+'/start',{})
      const note={complaint:'Synthetic check',diagnosis:'QA',treatment:'Synthetic plan',followUpRequired:false,
        diagnostics:{tests:[blood,image],reason:'QA',priority:'URGENT',required,reviewReason:'Synthetic review',intervalDays:2}}
      const rev=await api(doc2,'/consultations/'+id+'/draft?revision=0',note,200,'PUT')
      await api(doc2,'/consultations/'+id+'/complete?revision='+rev,{})
      await api(deskToken,'/reception/'+id+'/depart',{})
      return (await api(relToken,'/lab/records')).filter(t=>t.appointment_id===id)
    }
    const [first,scan]=await familyOrder(slots1[1],[blood,image])
    assert.equal(first.patient_id,rid)
    assert.equal((await records()).length,3)
    await api(patToken,familyPath,undefined,403)
    await act(tech,first.id,'CANCEL',{reason:'Synthetic cancellation'})
    const review=(t,action,reportId,token=doc2,status=200)=>api(token,'/lab/reviews/'+t.id,{action,reason:'Synthetic review',reportId},status)
    await review(first,'REMOVE',null,doc,403)
    await review(first,'REMOVE')
    const familyStatus=async t=>(await api(relToken,'/follow-ups/mine')).find(f=>f.original_appointment_id===t.appointment_id)
    assert.equal((await familyStatus(scan)).status,'WAITING_FOR_REPORT')
    const prepare=async t=>{
      await register(t)
      await act(tech,t.id,'IN_PROGRESS')
      const q=await draft(t)
      await submit(t,q)
      await check(t,q)
      return q
    }
    const result=await prepare(scan)
    const outcomes=await Promise.all([1,2].map(()=>fetch(base+'/lab/tests/'+scan.id,{method:'POST',
      headers:{Authorization:'Bearer '+verify,'Content-Type':'application/json'},body:JSON.stringify({action:'RELEASE',verified:false,reportId:result})})))
    assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,400])
    const familyFollow=await familyStatus(scan)
    assert.equal(familyFollow.status,'RECOMMENDED')
    assert.equal(familyFollow.required_count,1)
    assert.equal(familyFollow.recommended_date,sql("select ((now() at time zone 'Asia/Kolkata')::date+2)::text"))
    await api(patToken,'/lab/reports/'+result+'/download?link='+famLink.linkId,undefined,403)
    await api(relToken,'/family-members/'+famLink.linkId+'/medical-access?grant=true',undefined,204,'PATCH')
    await api(patToken,'/lab/reports/'+result+'/download?link='+famLink.linkId)
    assert.equal((await api(patToken,familyPath))[0].patient_id,rid)
    await patPage.goto('http://127.0.0.1:5173/dashboard/patient')
    const familyPanel=patPage.locator('#my-family')
    await familyPanel.getByRole('button',{name:'View',exact:true}).first().click()
    await familyPanel.getByRole('tab',{name:'Lab Reports'}).click()
    await familyPanel.getByRole('button',{name:'Book Follow-up'}).click()
    await patPage.waitForURL('**/doctors/'+d2)
    await patPage.locator('select[name=member] option[value="'+rid+'"]').waitFor({state:'attached'})
    assert.equal(await patPage.locator('select[name=member]').inputValue(),String(rid))
    const booked=await api(patToken,'/appointments/family',{...familyBooking,slot:slots1[2],type:'FOLLOW_UP',followUpId:familyFollow.id})
    assert.equal(sql('select patient_id from appointments where id='+booked.id),String(rid))
    for(const account of [relToken,patToken]) {
      const queue=await api(account,'/patients/me/emergency-updates')
      assert.equal(queue.positions.find(v=>v.appointment===booked.id)?.state,'VIRTUAL_WAITING')
      const token=queue.upcoming.find(a=>a.id===booked.id).queueToken
      assert.match(token,/^T-\d+$/)
      assert.ok(queue.notices.some(n=>n.messageBody?.includes(token)))
    }
    assert.equal((await familyStatus(scan)).status,'BOOKED')
    await api(relToken,'/family-members/'+famLink.linkId+'/medical-access?grant=false',undefined,204,'PATCH')
    await api(patToken,familyPath,undefined,403)
    console.log('PASS family permissions, required cancellation, changed requirements, simultaneous release, family booking and revocation')
    const [pending,urgent]=await familyOrder(slots1[3],[blood,image])
    const flagged=await prepare(urgent)
    const escalation={reportId:flagged,reason:'Synthetic urgent communication'}
    await act(tech,urgent.id,'FLAG',escalation,403)
    await act(verify,urgent.id,'FLAG',escalation)
    assert.equal((await familyStatus(urgent)).status,'RECOMMENDED')
    assert.equal((await queue(pending.id)).status,'RECOMMENDED')
    await review(urgent,'ACK',flagged,doc2,400)
    await act(verify,urgent.id,'COMMUNICATE',escalation)
    assert.ok((await api(doc2,'/lab/reviews')).find(r=>r.report_id===flagged))
    await review(urgent,'ACK',flagged)
    await release(urgent,flagged)
    const [earlier]=await familyOrder(slots1[4],[blood])
    await review(earlier,'EARLIER')
    assert.equal((await familyStatus(earlier)).status,'RECOMMENDED')
    assert.equal((await queue(earlier.id)).status,'RECOMMENDED')
    console.log('PASS urgent flag, communication, acknowledgement, clinician-directed earlier review with pending tests')
    const walkPhone=phone()
    const ticket=await api(deskToken,'/reception/walk-in',{phone:walkPhone,doctorId:d2,slot:slots1[5],verified:true,
      patient:{name:'Synthetic Walk In',dob:'1970-01-01',gender:'OTHER'},type:'REGULAR_OPD'})
    await api(deskToken,'/reception/doctors/'+d2+'/next',{})
    const visit='/consultations/'+ticket.id
    await api(doc2,visit+'/start',{})
    const saved=await api(doc2,visit+'/draft?revision=0',{complaint:'Checkup',diagnosis:'QA',treatment:'QA plan',
      diagnostics:{tests:[image],priority:'ROUTINE',reason:'QA'}},200,'PUT')
    await api(doc2,visit+'/complete?revision='+saved,{})
    await api(deskToken,'/reception/'+ticket.id+'/depart',{})
    const [walkTest]=(await api(tech,'/lab/queue/search',{phone:walkPhone})).tests
    assert.equal(walkTest.health_id,ticket.healthId)
    assert.equal(sql('select has_account from patients where id='+walkTest.patient_id),'f')
    const offline=await prepare(walkTest)
    await release(walkTest,offline)
    await api(patToken,'/lab/reports/'+offline,undefined,403)
    assert.equal(sql('select count(*) from follow_up_recommendations where original_appointment_id='+ticket.id),'0')
    console.log('PASS walk-in testing, verification and release without creating a login or follow-up')
    console.log('PASS Day 28 booking, queue, authorized report review, follow-up completion and prior records')
  } finally {
    await browser.close()
    await server.close()
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
