import test from 'node:test'
import assert from 'node:assert/strict'
import { ageAt, completion, editPayload } from '../src/account/profile.js'

test('age uses the local calendar and changes on the birthday', () => {
  assert.equal(ageAt('2000-12-20', new Date(2026,11,19)), 25)
  assert.equal(ageAt('2000-12-20', new Date(2026,11,20)), 26)
  assert.equal(ageAt('2026-12-20', new Date(2026,11,20)), 0)
  assert.equal(ageAt('2026-12-21', new Date(2026,11,20)), null)
})

test('completion identifies missing information without requiring optional health disclosures', () => {
  const values = { fullName:'Test Patient', phone:'1234567890', email:'test@example.test',
    gender:'OTHER', dateOfBirth:'1990-01-01', address:'  ' }
  assert.deepEqual(completion(values), {percent:56,missing:['Address','Contact name','Relationship','Emergency phone']})
  Object.assign(values,{address:'Test Street',emergencyContactName:'Test Contact',
    emergencyRelationship:'Friend',emergencyContactPhone:'1234567891'})
  assert.equal(completion(values).percent,100)
})

test('edit omits immutable identifiers and leaves the photo alone until explicitly changed', () => {
  const original = { id:3, userId:1, madeasiHealthId:'MID-TEST', email:'test@example.test', photo:'stored' }
  const body = JSON.parse(JSON.stringify(editPayload(original)))
  for(const key of Object.keys(original)) assert.ok(!(key in body) && !(key in body.details))
  assert.equal(editPayload(original,'').photo,'')
})
