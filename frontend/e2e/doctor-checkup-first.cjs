// Requires an isolated, schema-only QA database with pgcrypto, mock mail and the local profile.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { randomBytes, randomInt } = require('node:crypto')
const { chromium } = require('playwright')
const fs = require('node:fs')

const db = process.env.RECEPTION_QA_DB
assert.match(db || '', /^madeasi_(?:reception|checkup)_qa_[0-9]+$/)
const port = Number(process.env.QA_BACKEND_PORT || 18128)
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
const contact = phone()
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
      is_verified,application_status,status_at,submitted_at) values(${ownerId},'CHK${key}','Apex General ${key}','CLINIC','${phone()}',
      'Sector 62','Noida','UP','201301',true,'APPROVED',now(),now()) returning id`)
  )
  const du = user('doctor', 'DOCTOR')
  const pu = user('patient', 'PATIENT', contact)
  const pid = Number(
    sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender,allergies_summary,chronic_conditions)
      values(${pu},'MID${key}','Synthetic Checkup Patient','1996-05-12','MALE','Synthetic penicillin allergy','Synthetic mild asthma') returning id`)
  )
  const d = Number(
    sql(`insert into doctor_applications(user_id,full_name,status,authority,registration,registered_year)
      values(${du},'Synthetic Clinician','APPROVED','NMC','NMC-${key}',2014);
      insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification)
      values(${du},${h},'LIC-${key}','Synthetic Clinician','General Medicine','OPD','MBBS, MD') returning id`)
  )
  const schedule = {
    revision: 1,
    types: ['REGULAR_OPD'],
    dates: [],
    week: Array.from({ length: 7 }, (_, i) => ({
      day: i + 1,
      hours: { start: '00:00', end: '23:59', minutes: 10, breaks: [] },
    })),
  }
  sql(`insert into doctor_profile_details(doctor_id,schedule) values(${d},'${JSON.stringify(schedule)}')`)

  const adminToken = (await api(null, '/auth/login', { identifier: email('owner'), password })).accessToken
  const patientToken = (await api(null, '/auth/login', { identifier: email('patient'), password })).accessToken
  const deskCreated = await api(
    adminToken,
    `/hospital-admin/${h}/receptionists`,
    { fullName: 'Desk Operator', phone: phone(), email: email('desk') },
    201
  )
  const deskToken = (
    await api(null, '/auth/login', {
      identifier: email('desk'),
      password: deskCreated.temporaryPassword,
      newPassword: password,
    })
  ).accessToken

  const slots = (await api(deskToken, `/reception/doctors/${d}/slots`)).times.slice(-4)
  const today = (await api(deskToken, '/reception')).date

  // Online patient books appointment with reason for visit
  const booking = await api(
    patientToken,
    '/appointments',
    {
      hospitalId: h,
      doctorId: d,
      appointmentDate: today,
      slotTime: slots[0],
      patientId: pid,
      chiefComplaint: 'Persistent fever and sore throat for 3 days',
    },
    201
  )
  assert.equal(booking.status, 'CONFIRMED')
  assert.equal(booking.tokenNumber, 1)

  // Verify Receptionist checks in patient & activates the same token
  const verified = await api(deskToken, '/reception/verify', { id: booking.id, phone: contact })
  const activated = await api(deskToken, '/reception/check-in', {
    booking: { id: booking.id, phone: contact },
    patientId: verified.patient_id,
    verified: true,
  })

  assert.equal(activated.token,booking.queueToken)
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
  const folder = 'docs/day-25/'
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
    const deskPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    const patientPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    for (const p of [docPage, deskPage, patientPage]) {
      p.setDefaultTimeout(20000)
      p.on('pageerror', (e) => {
        throw new Error(`Page error: ${e.message}`)
      })
    }

    async function signIn(page, role) {
      await page.goto('http://127.0.0.1:5173/login')
      await page.locator('#login-identifier').fill(email(role))
      await page.locator('#login-password').fill(password)
      await page.locator('button[type=submit]').click()
    }

    await Promise.all([signIn(docPage, 'doctor'), signIn(deskPage, 'desk'), signIn(patientPage, 'patient')])

    // 1. Doctor lands directly in calm Waiting State with ZERO queue/operational buttons
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()
    assert.equal(await docPage.getByRole('button', { name: /Call next/i }).count(), 0)
    assert.equal(await docPage.getByRole('button', { name: /Pause queue/i }).count(), 0)
    assert.equal(await docPage.getByRole('button', { name: /No Show/i }).count(), 0)
    await shot(docPage, 'doctor-waiting')

    // 2. Receptionist clicks Call Next -> Patient details auto-appear on Doctor's main screen via WebSocket
    await deskPage.getByText('Today’s queue').waitFor()
    await deskPage.getByRole('button', { name: 'Call next', exact: true }).click()

    await docPage.getByRole('heading', { name: /Synthetic Checkup Patient/ }).waitFor()
    await docPage.getByText(`MID${key}`).waitFor()
    await docPage.getByText('Synthetic penicillin allergy').waitFor()
    await docPage.getByText('Synthetic mild asthma').waitFor()
    await docPage.getByText('Persistent fever and sore throat for 3 days').waitFor()

    // 3. Doctor opens Authorized Medical History only on demand
    await docPage.getByText('Authorized Medical History').click()
    await docPage.getByRole('button', { name: 'Request History Access' }).click()
    await patientPage.getByText('History access requested').waitFor()
    patientPage.once('dialog', (d) => d.accept())
    await patientPage.getByRole('button', { name: 'Grant access' }).click()
    await docPage.getByRole('button', { name: 'Load Authorized History' }).waitFor()
    await docPage.getByRole('button', { name: 'Load Authorized History' }).click()
    await docPage.getByText('No previous medical history available.').waitFor()
    await shot(docPage, 'doctor-checkup-desktop')

    // Responsive mobile check on Doctor checkup screen
    await docPage.setViewportSize({ width: 390, height: 844 })
    await shot(docPage, 'doctor-checkup-mobile')
    await docPage.setViewportSize({ width: 1280, height: 920 })

    // 4. Single-click Complete Consultation without popups -> saves record, notifies reception, returns to Waiting State
    await docPage.locator('[name=symptoms]').fill('Synthetic symptom note')
    await docPage.getByText(/Unsaved changes/).waitFor()
    const warned=()=>docPage.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})))
    assert.equal(await warned(),true)
    await docPage.getByRole('button',{name:'Save Draft'}).click()
    await docPage.getByText('Draft saved.').waitFor()
    assert.equal(await warned(),false)
    await docPage.reload()
    assert.equal(await docPage.locator('[name=symptoms]').inputValue(),'Synthetic symptom note')
    console.log('PASS unsaved edit guard, draft save, clean reload and authorized draft recovery')
    await docPage.locator('[name=observations]').fill('Synthetic clinical exam note')
    await docPage.locator('[name=diagnosis]').fill('Synthetic acute finding')
    await docPage.locator('[name=advice]').fill('Synthetic hydration and rest advice')
    await docPage.getByLabel('Follow-up required (Yes)').check()
    await docPage.getByLabel('Recommended after (days)').fill('2')
    await docPage.getByLabel('Follow-up Reason / Instructions').fill('Synthetic follow-up in 48 hours')
    await docPage.getByRole('button', { name: 'Create prescription' }).click()
    await docPage.getByRole('button', { name: 'Add medicine' }).click()
    await docPage.locator('[name=rx-0-name]').fill('Synthetic Tablet')
    await docPage.locator('[name=rx-0-strength]').fill('500 mg')
    await docPage.locator('[name=rx-0-form]').fill('Tablet')
    await docPage.locator('[name=rx-0-dose]').fill('1 tablet')
    await docPage.locator('[name=rx-0-frequency]').fill('Twice daily')
    await docPage.locator('[name=rx-0-duration]').fill('3')
    await docPage.locator('[name=rx-0-unit]').selectOption('days')

    await docPage.getByRole('button', { name: 'Complete Consultation' }).click()
    await docPage.getByText('Consultation completed. Clinical records finalized and reception notified.').waitFor()
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()

    // Reception receives notification & completion status over WebSocket
    await deskPage.getByText(/Consultation complete/).waitFor()
    await shot(deskPage, 'reception-notified')

    // Receptionist completes departure & pauses/resumes queue
    await deskPage.getByRole('button', { name: 'Confirm departure' }).first().click()
    await deskPage.getByText(/VISIT COMPLETED/).first().waitFor()

    // Schedule & Settings tab kept completely separate
    await docPage.getByRole('tab', { name: 'Schedule & Settings' }).click()
    await docPage.getByRole('link', { name: 'Profile & Availability' }).waitFor()
    await docPage.getByRole('button', { name: /Emergency Leave/ }).waitFor()
    await shot(docPage, 'doctor-settings-tab')
    await shot(patientPage, 'patient-post-consultation')

    console.log('PASS Doctor Checkup-First live WebSocket E2E + responsive captures')
  } finally {
    await browser.close()
    await server.close()
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
