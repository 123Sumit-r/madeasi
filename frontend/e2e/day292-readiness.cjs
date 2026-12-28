// Input is only a newly issued synthetic QA session, read via stdin. No key or password is required.
const assert=require('node:assert/strict')
const { chromium }=require('playwright')
const host='http://127.0.0.1:5199'
async function check(){
  const token=require('node:fs').readFileSync(0,'utf8').trim()
  assert.match(typeof token,/string/)
  if(!token || token.split('.').length!==3)throw Error('Missing QA session')
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    const page=await browser.newPage()
    await page.addInitScript(t=>sessionStorage.setItem('madeasi_auth_token',t),token)
    const apiCalls=[]
    await page.route('**/*',route=>{
      const req=route.request(), url=new URL(req.url())
      if(url.origin!==host || req.method()!=='GET') return route.abort()
      if(url.pathname.startsWith('/api/'))apiCalls.push(url.pathname)
      return route.continue()
    })
    await page.goto(host+'/search/hospitals/1/doctors/1')
    await page.getByRole('button',{name:'Book Appointment'}).click()
    await page.getByRole('button',{name:/^\d\d:\d\d$/}).first().click()
    const pay=page.getByRole('button',{name:/Pay ₹500 & Confirm Appointment/})
    await pay.waitFor()
    assert.ok(apiCalls.includes('/api/v1/billing/quote'))
    assert.equal(await pay.isEnabled(),process.argv.includes('--enabled'))
    console.log('PASS isolated patient booking screen, available OPD slot, INR 500, pay enabled = '+await pay.isEnabled()+'. No form submission.')
  } finally {await browser.close()}
}
check().catch(e=>{ console.error('QA browser readiness check failed',e.name);process.exitCode=1 })
