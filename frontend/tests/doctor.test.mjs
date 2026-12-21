import test from 'node:test'
import assert from 'node:assert/strict'
import { completion, shift, todayIST } from '../src/account/doctor.js'

test('calendar navigation respects month boundaries and leap years', () => {
  assert.equal(shift('2028-03-01', -1), '2028-02-29')
  assert.equal(shift('2026-12-29', 7), '2027-01-05')
  assert.equal(todayIST(), new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10))
})
test('zero fee and experience count, blank details do not', () => {
  const profile = {fullName:'A', specialization:'B', qualification:'C', medicalLicenseNo:'D',
    experienceYears:0, hospital:'E', consultationFee:0, details:{ biography:' ' }}
  assert.equal(completion(profile), 70)
  profile.details = { biography:'About', languages:'English', photo:'data' }
  assert.equal(completion(profile), 100)
})
