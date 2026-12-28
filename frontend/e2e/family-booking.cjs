// Requires an isolated, schema-only QA database with pgcrypto, mock mail and the local profile.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { randomBytes, randomInt } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const { chromium } = require('playwright')
const fs = require('node:fs')

const db = process.env.RECEPTION_QA_DB
assert.match(db || '', /^madeasi_(?:reception|checkup|family)_qa_[0-9]+$/)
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
const sonPhone = phone()
const auntPhone = phone()
const secondBookerPhone = phone()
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
    return Buffer.from(await response.arrayBuffer())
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
      is_verified,application_status,status_at,submitted_at) values(${ownerId},'FAM${key}','Horizon Family Clinic ${key}','CLINIC','${phone()}',
      'Sector 18','Noida','UP','201301',true,'APPROVED',now(),now()) returning id`)
  )
  const du = user('doctor', 'DOCTOR')
  const du2 = user('doctor2', 'DOCTOR')
  const sonUser = user('son', 'PATIENT', sonPhone)
  const auntUser = user('aunt', 'PATIENT', auntPhone)
  const secondBookerUser = user('sibling', 'PATIENT', secondBookerPhone)

  const sonPatient = Number(
    sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender,allergies_summary,chronic_conditions)
      values(${sonUser},'MID-SON-${key}','Synthetic Booker','1992-04-10','MALE','None','None') returning id`)
  )
  const auntPatient = Number(
    sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender,allergies_summary,chronic_conditions)
      values(${auntUser},'MID-AUNT-${key}','Synthetic Existing Relative','1970-08-20','FEMALE','Synthetic sulfa allergy','Synthetic hypertension') returning id`)
  )
  sql(`insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender)
    values(${secondBookerUser},'MID-SIB-${key}','Synthetic Sibling','1995-02-14','MALE')`)

  const makeDoctor = (uid, regSuffix, docName) =>
    Number(
      sql(`insert into doctor_applications(user_id,full_name,status,authority,registration,registered_year)
        values(${uid},'${docName}','APPROVED','NMC','${regSuffix}',2015);
        insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification)
        values(${uid},${h},'LIC-${regSuffix}','${docName}','General Medicine','OPD','MBBS, MD') returning id`)
    )

  const d1 = makeDoctor(du, `D1-${key}`, 'Synthetic Doctor One')
  const d2 = makeDoctor(du2, `D2-${key}`, 'Synthetic Doctor Two')
  const schedule = {
    revision: 1,
    types: ['REGULAR_OPD'],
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
    { fullName: 'Desk Coordinator', phone: phone(), email: email('desk') },
    201
  )
  const deskToken = (
    await api(null, '/auth/login', {
      identifier: email('desk'),
      password: deskCreated.temporaryPassword,
      newPassword: password,
    })
  ).accessToken

  const sonToken = (await api(null, '/auth/login', { identifier: email('son'), password })).accessToken
  const auntToken = (await api(null, '/auth/login', { identifier: email('aunt'), password })).accessToken
  const siblingToken = (await api(null, '/auth/login', { identifier: email('sibling'), password })).accessToken

  // Verify Existing Health ID linking requires multi-factor match & target patient approval
  await api(sonToken, '/family-members/link', {
    healthId: 'MID-UNKNOWN',
    dateOfBirth: '1970-08-20',
    phone: auntPhone,
    relationship: 'Mother',
  }, 400)
  const linkedPending = await api(sonToken, '/family-members/link', {
    healthId: `MID-AUNT-${key}`,
    dateOfBirth: '1970-08-20',
    phone: auntPhone,
    relationship: 'Other',
  }, 201)
  assert.equal(linkedPending.consentStatus, 'PENDING')

  // Aunt approves link in her account, sibling ALSO links Aunt for concurrency check
  await api(auntToken, `/family-members/${linkedPending.linkId}/respond?approve=true`, undefined, 204, 'PATCH')
  const siblingLink = await api(siblingToken, '/family-members/link', {
    healthId: `MID-AUNT-${key}`,
    dateOfBirth: '1970-08-20',
    phone: auntPhone,
    relationship: 'Mother',
  }, 201)
  await api(auntToken, `/family-members/${siblingLink.linkId}/respond?approve=true`, undefined, 204, 'PATCH')

  // Concurrent double-booking prevention for the same actual patient across 2 authorized accounts!
  const today = (await api(deskToken, '/reception')).date
  const slots1 = (await api(deskToken, `/reception/doctors/${d1}/slots`)).times.slice(-6)
  const slots2 = (await api(deskToken, `/reception/doctors/${d2}/slots`)).times.slice(-6)
  const raceSlot = slots1[0]
  assert.ok(slots2.includes(raceSlot), 'Need overlapping slot on doctor 2 for concurrency test')
  const bookWithTag = (tok, docId, who) =>
    api(tok, '/appointments/family', {
      patientId: auntPatient,
      healthId: `MID-AUNT-${key}`,
      hospitalId: h,
      doctorId: docId,
      date: today,
      slot: raceSlot,
      type: 'REGULAR_OPD',
      complaint: 'Routine check',
    }, [200, 409]).then((r) => ({ ...r, tok, who }))
  const raceResults = await Promise.all([bookWithTag(sonToken, d1, 'son'), bookWithTag(siblingToken, d2, 'sibling')])
  const winners = raceResults.filter((r) => r.id)
  assert.equal(winners.length, 1, 'Same patient double-booking across accounts must yield 1 booking and 1 409')
  await api(winners[0].tok, `/appointments/${winners[0].id}/cancel`, null, 200, 'PATCH')

  // Also test Aunt's privacy + explicit consent + withdrawal + unlink preserving records
  const auntList = (await api(sonToken, '/family-members')).members
  assert.ok(auntList.some((m) => m.linkId === linkedPending.linkId && m.consentStatus === 'GRANTED'))
  await api(sonToken, `/family-members/${linkedPending.linkId}/medical-history`, undefined, 403)
  console.log('PASS Existing Health ID multi-factor link + approval, cross-account same-patient double-booking protection, and default medical privacy')

  // Launch Vite preview and Chrome browsers (Son/Patient, Mother/Aunt verification, Receptionist, Doctor)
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
  const folder = 'docs/day-26/'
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
    const sonPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    const deskPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    const docPage = await browser.newPage({ viewport: { width: 1280, height: 920 } })
    for (const p of [sonPage, deskPage, docPage]) {
      p.setDefaultTimeout(20000)
      p.on('pageerror', (e) => { throw new Error(`Page error: ${e.message}`) })
    }
    const signIn = async (page, role) => {
      await page.goto('http://127.0.0.1:5173/login')
      await page.locator('#login-identifier').fill(email(role))
      await page.locator('#login-password').fill(password)
      await page.locator('button[type=submit]').click()
    }

    await Promise.all([signIn(sonPage, 'son'), signIn(deskPage, 'desk'), signIn(docPage, 'doctor')])

    // 1. In Patient Dashboard -> My Family Members: Add new Mother without account!
    const motherPhone = phone()
    await sonPage.locator('#my-family').waitFor()
    await sonPage.getByRole('button', { name: '+ Add Family Member' }).click()
    const familySection = sonPage.locator('#my-family')
    await familySection.getByPlaceholder('Patient full legal name').fill('Synthetic Mother')
    await familySection.locator('input[type=date]').fill('1964-07-15')
    await familySection.locator('select').nth(0).selectOption('FEMALE')
    await familySection.locator('select').nth(1).selectOption('Mother')
    await familySection.getByPlaceholder(/mobile number/i).fill(motherPhone)
    await familySection.getByRole('button', { name: 'Create Family Member Profile' }).click()
    await familySection.getByText('Synthetic Mother').waitFor()

    // Duplicate prevention check via API (same name+DOB should fail without distinctFrom)
    await api(sonToken, '/family-members/new', {
      fullName: 'Synthetic Mother',
      dateOfBirth: '1964-07-15',
      gender: 'FEMALE',
      relationship: 'Mother',
    }, 409)

    await shot(sonPage, 'patient-family-members-desktop')

    // 2. Son clicks "Book Appointment" for Mother -> Location -> Hospital -> Doctor -> Slot -> Confirm
    await familySection.locator('article', { hasText: 'Synthetic Mother' }).getByRole('button', { name: 'Book Appointment' }).click()
    await sonPage.waitForURL('**/search')
    await sonPage.getByRole('button', { name: 'Hospitals', exact: true }).click()
    await sonPage.getByLabel('Search by hospital name').fill(`Horizon Family Clinic ${key}`)
    await sonPage.getByPlaceholder('City, locality, sector or PIN').fill('Noida')
    await sonPage.getByRole('button', { name: 'Search', exact: true }).click()
    await sonPage.locator(`a[href="/search/hospitals/${h}"]`).first().click()
    await sonPage.locator(`a[href$="/doctors/${d1}"]`).filter({ hasText: 'View Profile' }).click()

    // Mother pre-selected in DoctorVisit!
    await sonPage.getByText('Who is this appointment for?').waitFor()
    await sonPage.locator('select[name=member]').waitFor()
    await sonPage.locator('fieldset button[aria-pressed]').last().click()
    await sonPage.getByLabel(/I confirmed the patient/).check()
    await sonPage.getByLabel('Chief Complaint').fill('Synthetic knee joint pain')
    await shot(sonPage, 'booking-select-family-desktop')

    const bookedResp = sonPage.waitForResponse((r) => r.url().endsWith('/appointments/family') && r.request().method() === 'POST')
    await sonPage.getByRole('button', { name: 'Confirm Appointment' }).click()
    const bookedJson = await (await bookedResp).json()
    const motherApptId = bookedJson.id

    // Confirmation banner shows Actual Patient Name, Booking Person Name, Health ID, Arrival Instructions!
    await sonPage.getByText(`Appointment Confirmed · #${motherApptId}`).waitFor()
    await sonPage.getByText('Arrival Instructions:').waitFor()
    await shot(sonPage, 'appointment-confirmation-desktop')

    // Keep synthetic appointment details out of the system clipboard.
    const copy = sonPage.getByRole('button', { name: 'Copy Arrival Instructions' })
    await sonPage.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async () => { throw new Error('Permission denied') } },
    }))
    await copy.click()
    await sonPage.getByText(/Could not copy/).waitFor()
    await sonPage.evaluate(() => {
      navigator.clipboard.writeText = async text => { window.copied = text }
    })
    await copy.click()
    await sonPage.getByText('Arrival instructions copied.').waitFor()
    const instructions = await sonPage.evaluate(() => window.copied)
    assert.ok(instructions.includes('Appointment #' + motherApptId))
    assert.match(instructions, /Synthetic Mother.*registered mobile number/)
    await sonPage.evaluate(() => { delete navigator.clipboard; delete window.copied })
    console.log('PASS clipboard denial and successful family arrival instructions')

    // Also test mobile & tablet responsiveness on Patient Dashboard with My Family Members
    await sonPage.setViewportSize({ width: 820, height: 1024 })
    await shot(sonPage, 'patient-family-tablet')
    await sonPage.setViewportSize({ width: 390, height: 844 })
    await shot(sonPage, 'patient-family-mobile')
    await sonPage.setViewportSize({ width: 320, height: 640 })
    const header = sonPage.getByRole('banner')
    const profile = header.getByRole('button', { name: 'Profile' })
    await profile.click()
    await header.getByRole('link', { name: 'Manage Profile' }).waitFor()
    assert.ok(await sonPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mobile profile overflow')
    await sonPage.keyboard.press('Escape')
    assert.equal(await profile.getAttribute('aria-expanded'), 'false')
    assert.ok(await profile.evaluate(el => document.activeElement === el))
    await header.getByRole('link', { name: /Notifications/ }).click()
    await sonPage.locator('#my-alerts').getByRole('button', { name: 'Show Recent' }).click()
    await sonPage.locator('#my-alerts').getByRole('button', { name: 'View All' }).waitFor()
    for (const id of ['my-health-records', 'my-family', 'my-appointments']) {
      await sonPage.locator('nav a[href="#' + id + '"]').click()
      await sonPage.waitForFunction(id => {
        const target = document.getElementById(id)
        const top = target.getBoundingClientRect().top
        return Math.abs(top - parseFloat(getComputedStyle(target).scrollMarginTop)) < 1 &&
          top >= document.querySelector('header').getBoundingClientRect().bottom && top < innerHeight
      }, id)
    }
    console.log('PASS mobile profile, notifications and dashboard section navigation')
    await sonPage.setViewportSize({ width: 1280, height: 920 })

    // 3. Mother arrives at hospital independently using HER OWN mobile phone + Appointment ID!
    await deskPage.getByRole('button', { name: 'Online', exact: true }).click()
    await deskPage.getByPlaceholder(/Appointment ID, Health ID/).fill(motherPhone)
    await deskPage.getByRole('button', { name: 'Lookup pending bookings' }).click()
    await deskPage.getByText(/Synthetic Mother/).first().waitFor()
    await deskPage.getByText(/Booked by:/).first().click()
    await deskPage.getByText('Verify the person receiving care').waitFor()
    await shot(deskPage, 'reception-family-verify-desktop')

    await deskPage.getByLabel('Late arrival review').fill('Arrived on time')
    await deskPage.getByLabel(/I verified the actual patient/).check()
    await deskPage.getByRole('button', { name: 'Confirm arrival and activate token' }).click()
    await deskPage.getByText(/WAITING · ONLINE/).waitFor()

    // 4. Reception clicks Call Next -> Doctor receives Mother's details (NOT Son's!) over WebSocket
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()
    await deskPage.locator('article', { hasText: 'Synthetic Doctor One' }).getByRole('button', { name: 'Call next', exact: true }).click()
    await docPage.getByRole('heading', { name: /Synthetic Mother/ }).waitFor()
    assert.equal(await docPage.getByText('Synthetic Booker').count(), 0)
    await shot(docPage, 'doctor-receives-mother-desktop')

    // Doctor completes consultation WITH prescription for Mother
    await docPage.locator('[name=symptoms]').fill('Knee stiffness when climbing stairs')
    await docPage.locator('[name=diagnosis]').fill('Synthetic Early Osteoarthritis')
    await docPage.locator('[name=advice]').fill('Low-impact exercise and warm compress')
    await docPage.getByRole('button', { name: 'Create prescription' }).click()
    await docPage.getByRole('button', { name: 'Add medicine' }).click()
    await docPage.locator('[name=rx-0-name]').fill('Synthetic Calcium')
    await docPage.locator('[name=rx-0-strength]').fill('500 mg')
    await docPage.locator('[name=rx-0-form]').fill('Tablet')
    await docPage.locator('[name=rx-0-dose]').fill('1 tablet')
    await docPage.locator('[name=rx-0-frequency]').fill('Once daily')
    await docPage.locator('[name=rx-0-duration]').fill('10')
    await docPage.locator('[name=rx-0-unit]').selectOption('days')
    await docPage.getByRole('button', { name: 'Complete Consultation' }).click()
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()

    // Verify Mother's record + prescription saved strictly under Mother's patient_id, NOT Son's!
    const motherPid = Number(sql(`select patient_id from appointments where id=${motherApptId}`))
    assert.notEqual(motherPid, sonPatient)
    assert.equal(sql(`select count(*) from health_records where patient_id=${motherPid}`), '1')
    assert.equal(sql(`select count(*) from health_records where patient_id=${sonPatient}`), '0')
    assert.equal(sql(`select count(*) from prescription_versions where appointment_id=${motherApptId}`), '1')
    assert.equal((await api(sonToken, '/consultations/mine')).records.length, 0, 'Son medical history must stay empty!')

    // Son cannot access Mother's medical records or prescriptions without consent
    const motherLinkId = (await api(sonToken, '/family-members')).members.find((m) => m.patientId === motherPid).linkId
    await api(sonToken, `/family-members/${motherLinkId}/medical-history`, undefined, 403)
    const rxVerId = Number(sql(`select id from prescription_versions where appointment_id=${motherApptId}`))
    await api(sonToken, `/family-members/${motherLinkId}/prescriptions/${rxVerId}/pdf`, undefined, 403)

    // Receptionist completes prescription handoff for Mother & marks departure
    await deskPage.getByText(/Consultation complete/).waitFor()
    const motherRow = deskPage.locator(`[data-visit="${motherApptId}"]`)
    const motherHealth = sql(`select madeasi_health_id from patients where id=${motherPid}`)
    await motherRow.getByText(/Prescription handoff/).click()
    await motherRow.getByLabel('Patient’s Health ID').fill(motherHealth)
    await motherRow.getByRole('checkbox').check()
    const rxPrint = deskPage.waitForResponse((r) => r.url().includes('output=PRINT') && r.status() === 200)
    await motherRow.getByRole('button', { name: 'Print prescription' }).click()
    await rxPrint
    await motherRow.getByRole('button', { name: 'Confirm prescription handed to patient' }).click()
    await motherRow.getByText('Prescription handed over').waitFor()
    await deskPage.getByRole('button', { name: 'Confirm departure' }).click()
    await deskPage.getByText(/VISIT COMPLETED/).first().waitFor()

    // 5. Book & complete a SECOND appointment for EXISTING adult relative (Aunt) WITHOUT prescription -> consent -> withdraw -> unlink!
    const auntAppt = await api(sonToken, '/appointments/family', {
      patientId: auntPatient,
      healthId: `MID-AUNT-${key}`,
      hospitalId: h,
      doctorId: d1,
      date: today,
      slot: slots1[1],
      type: 'REGULAR_OPD',
      complaint: 'BP follow-up',
    })
    await api(deskToken, '/reception/verify', { id: auntAppt.id, phone: auntPhone })
    await api(deskToken, '/reception/check-in', {
      booking: { id: auntAppt.id, phone: auntPhone },
      patientId: auntPatient,
      verified: true,
    })
    await deskPage.locator('article', { hasText: 'Synthetic Doctor One' }).getByRole('button', { name: 'Call next', exact: true }).click()
    await docPage.getByRole('heading', { name: /Synthetic Existing Relative/ }).waitFor()
    await docPage.locator('[name=diagnosis]').fill('Synthetic Controlled Hypertension')
    await docPage.locator('[name=advice]').fill('Continue lifestyle measures; no new medicine needed')
    await docPage.getByRole('button', { name: 'Complete Consultation' }).click()
    await docPage.getByRole('heading', { name: 'Waiting for Next Patient' }).waitFor()

    // Verify no empty prescription was generated & Aunt sees her record, Son does NOT until Aunt grants consent!
    assert.equal(sql(`select count(*) from prescription_versions where appointment_id=${auntAppt.id}`), '0')
    assert.equal((await api(auntToken, '/consultations/mine')).records.length, 1)
    assert.equal((await api(sonToken, '/consultations/mine')).records.length, 0)
    await api(sonToken, `/family-members/${linkedPending.linkId}/medical-history`, undefined, 403)

    // Aunt grants medical history access -> Son reads ONLY Aunt's authorized history -> Aunt withdraws -> rejected 403!
    await api(auntToken, `/family-members/${linkedPending.linkId}/medical-access?grant=true`, undefined, 204, 'PATCH')
    const shared = await api(sonToken, `/family-members/${linkedPending.linkId}/medical-history`)
    assert.equal(shared.length, 1)
    await api(auntToken, `/family-members/${linkedPending.linkId}/medical-access?grant=false`, undefined, 204, 'PATCH')
    await api(sonToken, `/family-members/${linkedPending.linkId}/medical-history`, undefined, 403)

    // Unlink Aunt -> records and patient identity remain 100% intact!
    await api(sonToken, `/family-members/${linkedPending.linkId}`, undefined, 204, 'DELETE')
    assert.equal((await api(auntToken, '/consultations/mine')).records.length, 1)
    assert.equal(sql(`select count(*) from patients where id=${auntPatient}`), '1')

    await delay(200)
    console.log('PASS Full Day 26 Family Booking, Independent Arrival, Checkup Privacy, Prescription/No-Rx, Consent & Unlink E2E!')
  } finally {
    await browser.close()
    await server.close()
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
