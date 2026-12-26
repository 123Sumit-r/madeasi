import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractDob, formatPatientAge } from '../src/account/profile.js'
import { clearFollowUpTarget, peekFollowUpTarget, setFollowUpTarget } from '../src/account/reception.js'

test('follow-up booking target stores and clears prefilled appointment metadata cleanly', () => {
  const store = new Map()
  globalThis.sessionStorage = {
    setItem: (k, v) => store.set(k, String(v)),
    getItem: (k) => store.get(k) ?? null,
    removeItem: (k) => store.delete(k),
  }

  const target = {
    followUpId: 42,
    patientId: 18,
    hospitalId: 3,
    doctorId: 9,
    recommendedDate: '2027-01-05',
    reason: 'Review blood pressure',
    patientName: 'Synthetic Patient',
    isFamily: true,
  }

  setFollowUpTarget(target)
  assert.deepEqual(peekFollowUpTarget(), target)

  clearFollowUpTarget()
  assert.equal(peekFollowUpTarget(), null)
  delete globalThis.sessionStorage
})

test('formatPatientAge computes accurate age from valid DOB and avoids misleading 0 yrs when missing', () => {
  const now = new Date(2026, 11, 25)
  assert.equal(extractDob('1990-06-14T18:30:00.000Z'), '1990-06-14')
  assert.equal(formatPatientAge({ date_of_birth: '1990-06-15' }, now), '36 yrs')
  assert.equal(formatPatientAge({ date_of_birth: '2026-06-15' }, now), '6 mos')
  assert.equal(formatPatientAge({ date_of_birth: '2026-12-10' }, now), '< 1 yr')
  assert.equal(formatPatientAge({ date_of_birth: '2026-12-25', age: 0 }, now), 'Not provided')
  assert.equal(formatPatientAge({ date_of_birth: null, age: 0 }, now), 'Not provided')
  assert.equal(formatPatientAge({ date_of_birth: 'invalid-date', age: 42 }, now), '42 yrs')
  assert.equal(formatPatientAge(null, now), 'Not provided')
})
