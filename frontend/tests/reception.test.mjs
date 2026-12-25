import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canCallNext,
  clearBookingFamilyTarget,
  familyDetails,
  identity,
  matchingMembers,
  peekBookingFamilyTarget,
  pendingArrival,
  RELATIONSHIPS,
  setBookingFamilyTarget,
} from '../src/account/reception.js'
import { postLoginPath } from '../src/utils/authRoutes.js'

test('reception sign-in returns to the correct portal',()=>{
  assert.equal(postLoginPath({role:'RECEPTIONIST'},'/dashboard/doctor',true),'/dashboard/reception')
})

test('only checked-in tokens can be called, including after a prior departure',()=>{
  const reserved={status:'WAITING',token_number:17}
  const arrived={...reserved,checked_in_at:'10:00',queue_token:'T-017'}
  assert.ok(pendingArrival(reserved))
  assert.ok(!pendingArrival(arrived))
  assert.ok(!canCallNext({},[reserved]))
  assert.ok(!canCallNext({paused:true},[arrived]))
  for(const status of ['CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED'])
    assert.ok(!canCallNext({},[arrived,{status}]))
  assert.ok(canCallNext({},[arrived,{status:'VISIT_COMPLETED'}]))
})

test('family member and walk-in identity excludes account details',()=>{
  const form=new FormData()
  form.set('patientName','  Synthetic patient ')
  form.set('gender','OTHER')
  form.set('dob','2001-01-01')
  form.set('accountId','12')
  assert.deepEqual(identity(form),{name:'Synthetic patient',gender:'OTHER',dob:'2001-01-01'})
})

const profiles=[{name:'Synthetic Relative',dob:'2000-02-01',id:17,healthId:'QA-MEMBER'}]
test('existing family choice only submits a known profile and its Health ID',()=>{
  const form=new FormData()
  form.set('member','54')
  assert.throws(()=>familyDetails(form,profiles))
  form.set('member','17')
  form.set('patientName','Ignored')
  assert.deepEqual(familyDetails(form,profiles),{patientId:17,healthId:'QA-MEMBER'})
})
test('new family registration requires manual review of potential duplicates',()=>{
  const form=new FormData()
  for(const [name,value] of Object.entries({member:'new',patientName:' synthetic relative ',dob:'2000-02-01',
    gender:'OTHER',relationship:'Parent',contact:'7777777777'}))form.set(name,value)
  assert.throws(()=>familyDetails(form,profiles))
  form.set('distinct','on')
  assert.deepEqual(familyDetails(form,profiles).distinctFrom,[17])
  form.set('dob','2001-01-01')
  assert.deepEqual(matchingMembers(profiles,identity(form)),[])
  assert.equal(familyDetails(form,profiles).relationship,'Parent')
})

test('supported family relationships and preselected booking target work cleanly', () => {
  assert.deepEqual(RELATIONSHIPS, ['Mother', 'Father', 'Spouse', 'Son', 'Daughter', 'Brother', 'Sister', 'Other'])
  const store = new Map()
  globalThis.sessionStorage = {
    setItem: (k, v) => store.set(k, String(v)),
    getItem: (k) => store.get(k) ?? null,
    removeItem: (k) => store.delete(k),
  }
  setBookingFamilyTarget(99)
  assert.equal(peekBookingFamilyTarget(), '99')
  clearBookingFamilyTarget()
  assert.equal(peekBookingFamilyTarget(), '')
  delete globalThis.sessionStorage
})
