import assert from 'node:assert/strict'
import test from 'node:test'
import { apiRequest } from '../src/services/apiClient.js'
import { pendingAccess } from '../src/account/policy.js'

test('registration sends multipart data without bearer or forced JSON content type', async t => {
  const data = new FormData()
  data.append('details', new Blob(['{}'], {type:'application/json'}))
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/v1/hospital-applications')
    assert.equal(options.body, data)
    assert.equal(options.headers.Authorization, undefined)
    assert.equal(options.headers['Content-Type'], undefined)
    return new Response(null, {status:201})
  })
  await apiRequest('/v1/hospital-applications', {method:'POST', token:'fixture', skipAuth:true, body:data})
})

test('document downloads keep bearer in header and preserve the binary response', async t => {
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.ok(!path.includes('fixture'))
    assert.equal(options.headers.Authorization,'Bearer fixture')
    return new Response(new Blob(['synthetic'], {type:'image/png'}))
  })
  const file = await apiRequest('/v1/hospital-applications/1/documents/licence', {token:'fixture',download:true})
  assert.equal(file.type,'image/png')
  assert.equal(await file.text(),'synthetic')
})

test('new representatives must confirm their mailbox before opening operations', () => {
  const user={role:'HOSPITAL_ADMIN',emailVerificationRequired:true}
  assert.equal(pendingAccess(user,'/dashboard/hospital'),true)
  assert.equal(pendingAccess(user,'/verification-pending'),false)
})
