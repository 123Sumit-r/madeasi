import assert from 'node:assert/strict'
import test from 'node:test'
import {buildNote,matches,sharingLabel,noteFields} from '../src/account/medical.js'

test('measurements remain optional and paired blood pressure is checked',()=>{
  const f=new FormData()
  f.set('complaint','  Synthetic complaint ')
  assert.equal(buildNote(f).complaint,'Synthetic complaint')
  assert.equal(buildNote(f).temperature,null)
  f.set('systolic','100')
  assert.throws(()=>buildNote(f))
  f.set('diastolic','110')
  assert.throws(()=>buildNote(f))
  f.set('diastolic','70')
  assert.equal(buildNote(f).diastolic,70)
  assert.ok(!('privateNotes' in noteFields))
})
test('history applies combined filters and inclusive dates to the correct hospital',()=>{
  const visit={doctor:'Test doctor',hospital:'Test site',specialization:'Synthetic',day:'2026-12-22',diagnosis:'Example',amendments:[{correction:'Updated'}]}
  assert.ok(matches(visit,{doctor:visit.doctor,hospital:visit.hospital,specialization:visit.specialization,from:visit.day,to:visit.day,search:' UPDATED '}))
  for(const filter of [{from:'2026-12-23'},{to:'2026-12-21'},{hospital:'Other'},{doctor:'Other'},{specialization:'Other'},{search:'missing'}])assert.ok(!matches(visit,filter))
})
test('withdrawal takes precedence over expiry and past grants no longer show as active',()=>{
  assert.equal(sharingLabel({access:'REVOKED',expires_at:'2000-01-01'}),'REVOKED')
  assert.equal(sharingLabel({access:'GRANTED',expires_at:'2000-01-01'}),'EXPIRED')
  assert.equal(sharingLabel({access:'GRANTED',expires_at:'2999-01-01'}),'GRANTED')
})
