// Run against the V1.1 accounts UI. Only local GETs can reach Nginx.
// All API calls, including reset submissions, are intercepted in the browser.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { randomBytes, randomUUID } = require('node:crypto')
const origin = 'http://127.0.0.1:18113'
const base = origin + '/reset-password'
const fragment = () => '#token=' + randomBytes(32).toString('base64url')

async function test() {
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    const page = await browser.newPage({serviceWorkers:'block'})
    page.setDefaultTimeout(6000)
    const submissions = []
    let unexpected = false
    await page.route('**/*', route => {
      const req = route.request()
      if (req.method()==='POST' && req.url()===origin+'/api/v1/auth/reset-password') {
        const body = req.postDataJSON()
        submissions.push({token:body.token, matched:body.newPassword===body.confirmPassword,
          auth:!!req.headers().authorization})
        return submissions.length===1
          ? route.fulfill({status:400,json:{message:'This link is invalid or expired. Request a new link.'}})
          : route.fulfill({status:204})
      }
      if(req.method()==='GET' && req.url().startsWith(origin+'/') && !req.url().includes('/api/'))
        return route.continue()
      unexpected = true
      return route.abort()
    })
    const heading = name => page.getByRole('heading',{name,exact:true}).waitFor()
    async function form() {
      await heading('Choose a new password')
      assert.ok(!page.url().includes('#') && !page.url().includes('?'))
      assert.ok(await page.evaluate(()=>!sessionStorage.length && !localStorage.length))
    }
    async function submit() {
      const fresh = randomUUID()
      await page.locator('#newPassword').fill(fresh)
      await page.locator('#confirmPassword').fill(fresh)
      await page.getByRole('button',{name:'Reset password',exact:true}).click()
    }
    const first = fragment(), replacement = fragment()
    await page.goto(base + first)
    await form()
    await page.reload()
    await heading('Invalid or expired link')
    await page.goto(base + first)
    await form()
    await page.locator('#newPassword').fill(randomUUID())
    await page.goto(base + replacement)
    await page.waitForFunction(()=>!location.hash && document.querySelector('#newPassword')?.value==='')
    await submit()
    await heading('Invalid or expired link')
    assert.ok(submissions[0].token===replacement.slice(7))
    await page.goto(base + first)
    await form()
    await submit()
    await heading('Password changed')
    assert.ok(submissions[1].token===first.slice(7))
    await page.goto(base + '/' + replacement)
    await form()
    await page.goto(base + '/#token=short')
    await heading('Invalid or expired link')
    await page.goto(origin + '/verify-email' + fragment())
    await heading('Confirm your email')
    assert.ok(!page.url().includes('#'))
    assert.ok(submissions.length===2 && submissions.every(s=>s.matched && !s.auth))
    assert.ok(!unexpected)
    console.log('Reset routing passed. Direct, reload, same-tab replacement, expired response, success, trailing slash, malformed fragment and verification checked. Zero API requests left the browser.')
  } finally { await browser.close() }
}
test().catch(()=>{ console.error('Reset routing check failed. Test values withheld.'); process.exitCode=1 })
