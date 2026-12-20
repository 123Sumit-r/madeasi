import test from 'node:test'
import assert from 'node:assert/strict'
import { emailLabel, pendingAccess } from '../src/account/policy.js'

test('email ownership is independent of administrative verification',()=>{
  assert.equal(emailLabel({isVerified:true,emailVerificationRequired:true}),'Email verification required')
  assert.equal(emailLabel({emailVerified:true,isVerified:false}),'Email verified')
  assert.equal(emailLabel({role:'DOCTOR'}),'Email unconfirmed')
})
test('pending session must stay on verification screen',()=>{
  assert.equal(pendingAccess({emailVerificationRequired:true},'/dashboard/patient'),true)
  assert.equal(pendingAccess({emailVerificationRequired:true},'/verification-pending'),false)
  assert.equal(pendingAccess({emailVerified:true},'/feedback'),false)
})
