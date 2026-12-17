import test from 'node:test'
import assert from 'node:assert/strict'
import { categories, demoIdentity, dimensions, statuses } from '../src/beta/config.js'

test('beta registration produces distinct fictional patient identities',()=>{
  const a=demoIdentity(), b=demoIdentity()
  assert.equal(a.role,'PATIENT')
  assert.match(a.email,/^tester-[a-f0-9]{16}@beta\.example\.test$/)
  assert.ok(a.password!==b.password && a.email!==b.email && a.phone!==b.phone)
  assert.ok(a.madeasiHealthId.startsWith('DEMO-'))
})

test('feedback form covers the rating, category and status contract',()=>{
  assert.equal(Object.keys(categories).length,9)
  assert.equal(Object.keys(dimensions).length,5)
  assert.deepEqual(statuses,['NEW','UNDER_REVIEW','IN_PROGRESS','RESOLVED','CLOSED'])
})
