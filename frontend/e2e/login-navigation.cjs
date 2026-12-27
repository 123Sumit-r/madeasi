// Run against the accounts-enabled local Vite app. All API traffic stays in the browser test.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { randomUUID } = require('node:crypto')
const origin = 'http://localhost:5173'

async function check(browser) {
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const link = name => page.getByRole('link', { name, exact: true })
  const join = button('Join MADEASI')
  const mobileToggle = button('Toggle Navigation Menu')
  const press = key => page.keyboard.press(key)
  const login = async () => {
    await page.goto(origin + '/login')
    await button('Sign In to MADEASI').waitFor()
  }
  let role, pending, sent
  await page.routeWebSocket('**/api/live', () => {})
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/v1/auth/login') {
      sent = request.postDataJSON()
      if (!role) return route.fulfill({ status: 401, json: { message: 'Invalid login' } })
      return route.fulfill({ json: {
        // The live client checks token expiry even when the socket is intercepted.
        accessToken: 'mock.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now()/1000)+300 })).toString('base64url') + '.mock',
        user: { id: 42, email: 'example@example.test', role },
      } })
    }
    if (path === '/api/v1/auth/verification-status') {
      return route.fulfill({ json: { emailVerified: !pending, emailVerificationRequired: pending } })
    }
    if (path === '/api/v1/doctor-applications/mine') return route.fulfill({ json: {
      status:'DRAFT',sites:[],history:[],invitation:[],documents:[],
    } })
    if (path === '/api/v1/hospital-applications/mine') return route.fulfill({ json: {} })
    if (path === '/api/v1/hospitals/admin/42') return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: { message: 'No dashboard fixtures' } })
  })

  await login()
  const options = [['Register as Doctor', '/register/doctor'], ['Register Your Hospital', '/register/hospital']]
  assert.equal(await page.locator('main a[href^="/register/"]').count(), 0)
  for (const width of [320, 390, 820, 1024, 1280, 1440]) {
    const mobile = width < 1024
    await page.setViewportSize({ width, height: width === 320 ? 568 : 850 })
    if (process.env.NAV_SHOTS) await page.screenshot({ path: '.verification-logs/card-' + width + '.png' })
    for (const [name, path] of options) {
      if (mobile) await mobileToggle.click()
      assert.equal(await join.getAttribute('aria-expanded'), 'false')
      await join.click()
      await link(name).waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      const box = await link(name).boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width)
      if (process.env.NAV_SHOTS && name === options[0][0]) {
        await page.screenshot({ path: '.verification-logs/login-' + width + '.png', animations: 'disabled' })
      }
      await link(name).click()
      await page.waitForURL(origin + path)
      await page.getByRole('heading', { name, exact: true }).waitFor()
      assert.equal(await link(name).isVisible(), false)
      await login()
    }
    console.log('Both registration pages reached at width', width)
  }
  await join.click()
  await page.locator('#login-identifier').click()
  assert.equal(await join.getAttribute('aria-expanded'), 'false')
  await join.focus()
  await press('ArrowUp')
  await page.locator('a[href="/register/hospital"]:focus').waitFor()
  await press('ArrowDown')
  await page.locator('a[href="/register/doctor"]:focus').waitFor()
  await press('Escape')
  assert.ok(await join.evaluate(el => document.activeElement === el))
  await press('Space')
  await press('Tab')
  await page.locator('a[href="/register/doctor"]:focus').waitFor()
  await press('Tab')
  await press('Tab')
  await page.locator('header a[href="/login"]:focus').waitFor()
  assert.equal(await join.getAttribute('aria-expanded'), 'false')
  assert.equal(await page.locator('header').getByRole('link', { name: 'Register Health ID' }).getAttribute('href'), '/register')
  await join.click()
  await page.setViewportSize({ width: 820, height: 920 })
  await mobileToggle.click()
  await join.click()
  await press('Escape')
  assert.equal(await join.getAttribute('aria-expanded'), 'false')
  await press('Escape')
  assert.equal(await mobileToggle.getAttribute('aria-expanded'), 'false')
  await mobileToggle.click()
  await join.click()
  await page.mouse.click(12, 830)
  assert.equal(await mobileToggle.getAttribute('aria-expanded'), 'false')
  await link('Register Here').click()
  await page.waitForURL(origin + '/register')
  await login()
  await link('Forgot Password?').click()
  await page.waitForURL(origin + '/forgot-password')
  await login()
  await button('Show password').click()
  assert.equal(await page.locator('#login-password').getAttribute('type'), 'text')
  await button('Hide password').click()
  assert.equal(await page.locator('#login-password').getAttribute('type'), 'password')
  console.log('Keyboard, dismissal, patient registration, reset link and password toggle passed')

  for (const [type, target] of [
    [null, '/login'], ['PATIENT', '/dashboard/patient'], ['DOCTOR', '/doctor/onboarding'],
    ['HOSPITAL_ADMIN', '/dashboard/hospital'], ['SYSTEM_ADMIN', '/dashboard/admin'],
    ['LAB_STAFF', '/dashboard/doctor'], ['DOCTOR', '/verification-pending'],
  ]) {
    role = type
    pending = target === '/verification-pending'
    for (const identifier of ['example@example.test', '9000000000']) {
      await page.evaluate(() => sessionStorage.clear())
      await login()
      const tab = button(role && role !== 'PATIENT' ? 'Doctor / Admin / Reception' : 'Patient')
      await tab.click()
      assert.equal(await tab.getAttribute('aria-pressed'), 'true')
      await page.locator('#login-identifier').fill(identifier)
      await page.locator('#login-password').fill(randomUUID())
      await button('Sign In to MADEASI').click()
      if (!role) await page.getByRole('alert').waitFor()
      else await page.waitForURL(origin + target)
      assert.equal(sent.identifier, identifier)
    }
    console.log('Email and mobile form routing passed for', target)
  }
  assert.deepEqual(errors, [])
}

chromium.launch({ channel: 'chrome', headless: true }).then(async browser => {
  try { await check(browser) } finally { await browser.close() }
}).catch(error => { console.error(error); process.exitCode = 1 })
