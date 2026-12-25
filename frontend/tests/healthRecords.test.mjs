import { test } from 'node:test'
import assert from 'node:assert/strict'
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
