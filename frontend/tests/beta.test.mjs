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

test('paired registration accepts only a synthetic ID and generates a fresh password',()=>{
  const demo=demoIdentity('#demo=0123456789abcdef')
  assert.equal(demo.email,'tester-0123456789abcdef@beta.example.test')
  assert.equal(demo.phone,'SIM-0123456789abcdef')
  assert.notEqual(demo.password,demoIdentity('#demo=0123456789abcdef').password)
  for(const fragment of ['#demo=somebody@example.test','#demo=0123456789abcdef&next=other','#demo=abcd']) {
    const generated=demoIdentity(fragment)
    assert.match(generated.email,/^tester-[a-f0-9]{16}@beta\.example\.test$/)
    assert.notEqual(generated.email,demo.email)
  }
})

test('feedback form covers the rating, category and status contract',()=>{
  assert.equal(Object.keys(categories).length,9)
  assert.equal(Object.keys(dimensions).length,5)
  assert.deepEqual(statuses,['NEW','UNDER_REVIEW','IN_PROGRESS','RESOLVED','CLOSED'])
})
