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
  const folder = 'docs/day-27/'
  fs.mkdirSync(folder, { recursive: true })
  const shot = async (page, name) => {
    await page.evaluate(() => document.fonts.ready)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow ${name}`)
    await page.screenshot({
      path: `${folder}${name}.png`,
      fullPage: true,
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

    await docPage.getByLabel('Follow-up required (Yes)').check()
    await docPage.getByLabel('Recommended after (days)').fill('7')
    await docPage.getByLabel('Follow-up Reason / Instructions').fill('Review blood pressure and treatment response')
    await shot(docPage, 'doctor-followup-recommendation-desktop')

    await docPage.getByRole('button', { name: 'Complete Consultation' }).click()
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()
    await api(deskToken, `/reception/${initAppt.id}/depart`, {})

    // Verify zero duplicate follow-up recommendations & initial RECOMMENDED reminder persisted!
    assert.equal(sql(`select count(*) from follow_up_recommendations where original_appointment_id=${initAppt.id}`), '1')
    assert.equal(sql(`select count(*) from follow_up_reminders where recipient_user_id=${pu} and reminder_kind='RECOMMENDED'`), '1')
    const fuId = Number(sql(`select id from follow_up_recommendations where original_appointment_id=${initAppt.id}`))

    // 2. Patient opens My Health Records (4 dedicated tabs, separate Medical History & My Prescriptions nav removed!)
    await patPage.reload()
    await patPage.locator('#my-health-records').waitFor()
    assert.equal(await patPage.getByRole('link', { name: 'My Health Records', exact: true }).count(), 1)
    assert.equal(await patPage.getByRole('link', { name: 'Medical History', exact: true }).count(), 0)
    const hrSection = patPage.locator('#my-health-records')
    await hrSection.getByRole('tab', { name: /Health Summary/ }).waitFor()
    await hrSection.getByRole('tab', { name: /Consultation History/ }).waitFor()
    await hrSection.getByRole('tab', { name: /My Prescriptions/ }).waitFor()
    await hrSection.getByRole('tab', { name: /Follow-up Appointments/ }).waitFor()

    // Tab 1: Health Summary shows computed adult age (36 yrs), allergies & conditions cleanly
    await hrSection.getByText('36 yrs').waitFor()
    await hrSection.getByText('Synthetic dust allergy').waitFor()
    await hrSection.getByText('Mild Migraine').waitFor()
    await shot(patPage, 'day27-1-health-summary-desktop')

    // Tab 3: Switch directly to My Prescriptions WITHOUT opening Consultation History!
    await hrSection.getByRole('tab', { name: /My Prescriptions/ }).click()
    await hrSection.getByText('Synthetic Antihypertensive').first().waitFor()
    await hrSection.getByText(/View Prescription · Version 1/).click()
    const downloadPromise = patPage.waitForEvent('download')
    await hrSection.getByRole('button', { name: 'Download PDF' }).click()
    assert.equal(await (await downloadPromise).failure(), null)

    await shot(patPage, 'day27-1-prescriptions-tab-desktop')
    await patPage.setViewportSize({ width: 820, height: 1024 })
    await shot(patPage, 'day27-1-prescriptions-tab-tablet')
    await patPage.setViewportSize({ width: 390, height: 844 })
    await shot(patPage, 'day27-1-prescriptions-tab-mobile')
    await patPage.setViewportSize({ width: 1280, height: 920 })

    // Tab 2: Consultation History displays completed visit, findings & medical advice
    await hrSection.getByRole('tab', { name: /Consultation History/ }).click()
    await hrSection.getByText('Stage 1 Essential Hypertension').first().waitFor()
    await shot(patPage, 'day27-1-consultations-tab-desktop')

    // Tab 4: Follow-up Appointments tab
    await hrSection.getByRole('tab', { name: /Follow-up Appointments/ }).click()
    await hrSection.getByText('Review blood pressure and treatment response').first().waitFor()
    await shot(patPage, 'patient-my-health-records-desktop')

    // 3. Test Family Member Health Records Isolation (Relative gets consultation WITHOUT prescription; Patient blocked 403 until consent)
    const relAppt = await api(relToken, '/appointments', {
      patientId: rid,
      doctorId: d2,
      hospitalId: h,
      appointmentDate: today,
      slotTime: slots1[1],
      chiefComplaint: 'Annual wellness exam',
    }, 201)
    await api(deskToken, '/reception/verify', { id: relAppt.id, phone: relPhone })
    await api(deskToken, '/reception/check-in', { booking: { id: relAppt.id, phone: relPhone }, patientId: rid, verified: true })
    await api(deskToken, `/reception/doctors/${d2}/next`, {})
    const doc2Token = (await api(null, '/auth/login', { identifier: email('doctor2'), password })).accessToken
    await api(doc2Token, `/consultations/${relAppt.id}/start`, {})
    const relRev = await api(doc2Token, `/consultations/${relAppt.id}/draft?revision=0`, {
      complaint: 'Annual wellness exam',
      diagnosis: 'Normal Wellness Assessment',
      treatment: 'Continue healthy diet',
      followUpRequired: false,
    }, 200, 'PUT')
    await api(doc2Token, `/consultations/${relAppt.id}/complete?revision=${relRev}`, {})
    await api(deskToken, `/reception/${relAppt.id}/depart`, {})

    // Without consent -> Patient gets 403 on family health records; WITH consent -> reuses same 4 tabs strictly for Relative!
    await api(patToken, `/family-members/${famLink.linkId}/health-records`, undefined, 403)
    await api(relToken, `/family-members/${famLink.linkId}/medical-access?grant=true`, undefined, 204, 'PATCH')
    await patPage.reload()
    const famSection = patPage.locator('#my-family')
    await famSection.getByRole('button', { name: 'View' }).first().click()
    await famSection.getByRole('tab', { name: /Consultation History/ }).click()
    await famSection.getByText('Normal Wellness Assessment').first().waitFor()
    await famSection.getByText('No prescription issued').first().waitFor()
    // Relative has zero prescriptions -> My Prescriptions tab STILL remains visible with explicit empty state!
    await famSection.getByRole('tab', { name: /My Prescriptions/ }).click()
    await famSection.getByText('No prescriptions available yet.').waitFor()
    await shot(patPage, 'day27-1-family-prescriptions-empty-desktop')

    // 4. Patient clicks Book Follow-up from Follow-up Appointments tab -> books follow-up appointment -> Status BOOKED
    await patPage.locator('#my-health-records').getByRole('tab', { name: /Follow-up Appointments/ }).click()
    await patPage.locator('#my-health-records').getByRole('button', { name: 'Book Follow-up' }).first().click()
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
    await shot(docPage, 'doctor-followup-visit-desktop')

    await docPage.locator('[name=diagnosis]').fill('Blood pressure improved cleanly')
    await docPage.locator('[name=advice]').fill('Continue current care plan')
    await docPage.getByRole('button', { name: 'Complete Consultation' }).click()
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()
    await api(deskToken, `/reception/${fuBooked.id}/depart`, {})

    assert.equal(sql(`select status from follow_up_recommendations where id=${fuId}`), 'COMPLETED')
    assert.equal(sql(`select count(*) from health_records where patient_id=${pid}`), '2', 'Both original and follow-up records preserved')

    // Confirm COMPLETED follow-up cannot receive spurious overdue reminders
    assert.equal(sql(`select count(*) from follow_up_reminders where follow_up_id=${fuId} and reminder_kind='OVERDUE'`), '0')

    await delay(200)
    console.log('PASS Complete Day 27 Unified My Health Records, Follow-ups, Reminders, Reception & Doctor E2E!')
  } finally {
    await browser.close()
    await server.close()
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
