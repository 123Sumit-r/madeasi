// Invoked only by the isolated day8 harness. No URLs, credentials or email bodies in output.
const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { setTimeout: sleep } = require('node:timers/promises')

module.exports = async function accounts({p, origin, email, sql, step, see, password}) {
  const original = randomBytes(6).toString('base64url')
  const field = name => p.locator('[name="' + name + '"]')
  const submit = () => p.locator('form button[type=submit]').click()
  const click = name => p.getByRole('button', {name, exact:true}).click()
  const inbox = 'http://127.0.0.1:8025/api/v1/'
  async function mail(subject, path) {
    for (let i=0;i<60;i++) {
      const {messages} = await (await fetch(inbox+'messages')).json()
      const item = messages.find(m => m.Subject === 'MADEASI | '+subject && m.To[0].Address === email)
      if (item) {
        if (!path) return
        const message = await (await fetch(inbox+'message/'+item.ID)).json()
        const link = message.Text.split(/\s+/).find(s => s.startsWith(origin+'/'+path+'#token='))
        assert.ok(link && /^[A-Za-z0-9_-]{43}$/.test(link.split('=')[1]))
        return link
      }
      await sleep(150)
    }
    throw new Error('Missing test notice')
  }
  async function check(route, body, session, expected) {
    const res = await fetch(origin+'/api/v1/'+route,{
      method:body?'POST':'GET', redirect:'error',
      headers:{'Content-Type':'application/json', ...(session && {Authorization:'Bearer '+session})},
      body:body ? JSON.stringify(body) : undefined
    })
    assert.equal(res.status,expected)
  }
  step('short password, mismatch, show/hide and registration')
  const phone = '+919000000004'
  for (const [key,value] of Object.entries({email,phone,fullName:'Test Patient',dob:'1990-01-01',
    password:original.slice(1),confirmPassword:original.slice(1)})) await field(key).fill(value)
  await submit()
  assert.ok(await field('password').evaluate(el => el.validity.tooShort))
  await field('password').fill(original)
  await field('confirmPassword').fill(original+'X')
  await click('Show password')
  assert.equal(await field('password').getAttribute('type'),'text')
  await click('Hide password')
  await submit()
  await see(p,'Passwords do not match.')
  await field('confirmPassword').fill(original)
  const response = p.waitForResponse(r => r.url().endsWith('/auth/register'))
  await submit()
  const registered = await response
  assert.equal(registered.status(),201)
  const {accessToken, user} = await registered.json()
  const payload = registered.request().postDataJSON()
  await see(p,payload.patient.madeasiHealthId)
  assert.match(payload.patient.madeasiHealthId,/^MID-\d{4}-\d{4}-\d{4}$/)
  assert.equal(sql("select count(*) from patients where full_name='Test Patient' and date_of_birth='1990-01-01' and user_id="+Number(user.id)),'1')
  step('duplicate email and phone, protected information and booking')
  await check('auth/register',{...payload,phone:'+919000000008'},null,409)
  await check('auth/register',{...payload,email:'duplicate@example.test'},null,409)
  await check('patients',null,accessToken,403)
  await check('appointments',{},accessToken,403)
  await p.getByRole('link',{name:'Continue to verification'}).click()
  await see(p,'Verification pending')
  await p.goto(origin+'/dashboard/patient')
  await p.waitForURL(origin+'/verification-pending')
  step('verification, replacement link, email confirmed and welcome')
  const first = await mail('Verify your email','verify-email')
  await click('Resend verification')
  const latest = await mail('New verification link','verify-email')
  await check('auth/verify-email',{token:first.split('=')[1]},accessToken,400)
  await p.goto(latest)
  await click('Verify email')
  await see(p,'Email verified')
  await mail('Email verified')
  await mail('Welcome to MADEASI')
  await check('auth/verify-email',{token:latest.split('=')[1]},accessToken,400)
  await p.getByRole('link',{name:'Open dashboard'}).click()
  await see(p,'Test Patient')
  await click('Sign Out')
  step('forgot password, reset, confirmation and session invalidation')
  await p.getByRole('link',{name:'Forgot Password?'}).click()
  await field('email').fill(email)
  await click('Send reset link')
  await see(p,'Check your inbox')
  const reset = await mail('Reset your password','reset-password')
  await p.goto(reset)
  await field('newPassword').fill(password)
  assert.ok(p.url() === origin+'/reset-password')
  await field('confirmPassword').fill(password+'X')
  await click('Reset password')
  await see(p,'Passwords do not match.')
  await field('confirmPassword').fill(password)
  await click('Reset password')
  await see(p,'Password changed')
  await mail('Password changed')
  await check('auth/me',null,accessToken,401)
  await check('auth/login',{identifier:email,password:original},null,401)
  await check('auth/reset-password',{token:reset.split('=')[1],newPassword:original,confirmPassword:original},null,400)
  assert.equal(sql("select count(*) from account_events where event in ('PASSWORD_CHANGED','EMAIL_CONFIRMED') and user_id="+Number(user.id)),'2')
  step('new password login')
  await p.getByRole('link',{name:'Back to login'}).click()
  await p.locator('form input[type=text]').fill(email)
  await p.locator('#login-password').fill(password)
  await submit()
  await see(p,'Test Patient')
}
