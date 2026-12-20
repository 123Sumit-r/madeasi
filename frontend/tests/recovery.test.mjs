import test from 'node:test'
import assert from 'node:assert/strict'
import { passwordIssue, takeLink } from '../src/account/policy.js'
import { ApiError, apiRequest } from '../src/services/apiClient.js'

test('password controls count Unicode characters and UTF-8 bytes without truncation',()=>{
  const accepted='a longer passphrase'
  assert.equal(passwordIssue(accepted,accepted),'')
  assert.ok(passwordIssue('short','short'))
  assert.ok(passwordIssue(accepted,accepted+' '))
  assert.ok(passwordIssue('é'.repeat(37),'é'.repeat(37)))
})
test('password controls reject malformed Unicode and null bytes and allow exactly 72 bytes',()=>{
  for (const candidate of ['two pears & one \ud800', 'blue river\0by the sea', 'abcdefghijklm🌱', '⭐'.repeat(23)+'skys']) {
    assert.ok(passwordIssue(candidate,candidate))
  }
  const exact='⭐'.repeat(23)+'sky'
  assert.equal(passwordIssue(exact,exact),'')
})
test('one-time links strip fragment and query and reject malformed values',()=>{
  let url
  const read=hash=>takeLink({hash,pathname:'/reset-password'},{replaceState:(_s,_u,p)=>{url=p}})
  assert.equal(read('#token='+'Z'.repeat(43)).length,43)
  assert.equal(url,'/reset-password')
  assert.equal(read('#token=%3Cb%3E'),'')
  assert.equal(read('#token='+'Z'.repeat(43)+'&token='+'Q'.repeat(43)),'')
  assert.equal(read('#token='+'-'.repeat(42)+'_'),'-'.repeat(42)+'_')
})

test('reset workflow extracts fragment token cleanly and handles 204 success and 400 invalid/expired responses', async () => {
  const sampleToken = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE'
  assert.equal(sampleToken.length, 43)
  let replacedPath = ''
  const extracted = takeLink(
    { hash: `#token=${sampleToken}`, pathname: '/reset-password' },
    { replaceState: (_s, _u, path) => { replacedPath = path } }
  )
  assert.equal(extracted, sampleToken)
  assert.equal(replacedPath, '/reset-password')

  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method, body: JSON.parse(init.body), headers: init.headers })
    if (calls.length === 1) {
      return new Response(null, { status: 204 })
    }
    return new Response(JSON.stringify({ message: 'This link is invalid or expired. Request a new link.' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    })
  }

  try {
    const ok = await apiRequest('/v1/auth/reset-password', {
      method: 'POST',
      skipAuth: true,
      body: {
        token: extracted,
        newPassword: 'cypress-orchid-meadow-74',
        confirmPassword: 'cypress-orchid-meadow-74',
      },
    })
    assert.equal(ok, null)
    assert.equal(calls[0].body.token, sampleToken)
    assert.equal(calls[0].headers.Authorization, undefined)

    await assert.rejects(
      () =>
        apiRequest('/v1/auth/reset-password', {
          method: 'POST',
          skipAuth: true,
          body: {
            token: extracted,
            newPassword: 'cypress-orchid-meadow-74',
            confirmPassword: 'cypress-orchid-meadow-74',
          },
        }),
      (err) =>
        err instanceof ApiError &&
        err.status === 400 &&
        /invalid or expired/i.test(err.message)
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('development registration and reset allow eight characters and reject weak choices', () => {
  for (const candidate of ['R3d!fer', 'password', 'Passw0rd!', 'qwerty12', '12345678', 'letmein1', 'abcdabcd'])
    assert.ok(passwordIssue(candidate, candidate, 8))
  assert.equal(passwordIssue('R3d!fern', 'R3d!fern', 8), '')
  assert.ok(passwordIssue('R3d!fern', 'R3d!fern'))
  assert.ok(passwordIssue('R3d!fern', 'R3d!ferN', 8))
  assert.ok(passwordIssue('\u{1f3b5}'.repeat(17)+'abcde', '\u{1f3b5}'.repeat(17)+'abcde', 8))
})
