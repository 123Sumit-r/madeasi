import test from 'node:test'
import assert from 'node:assert/strict'
import {siteFrom,decisions} from '../src/account/doctorApplication.js'

function form(){
  const f=new FormData()
  for(const [k,v] of Object.entries({hospitalId:12,department:'OPD',fee:450,day:3,start:'08:30',end:'12:30',minutes:20,types:'FOLLOW_UP'}))f.set(k,v)
  return f
}
test('hospital settings preserve dated overrides and calendar revision',()=>{
  const f=form()
  f.append('day',5)
  const dates=[{date:'2030-04-03',kind:'LEAVE'}]
  const site=siteFrom(f,{revision:4,dates})
  assert.equal(site.hospitalId,12)
  assert.equal(site.fee,450)
  assert.equal(site.schedule.revision,4)
  assert.deepEqual(site.schedule.dates,dates)
  assert.deepEqual(site.schedule.week.map(w=>w.day),[3,5])
})
test('reject empty day and visit selections and reversed hours',()=>{
  for(const k of ['day','types']){
    const f=form()
    f.delete(k)
    assert.throws(()=>siteFrom(f))
  }
  const f=form()
  f.set('end','08:30')
  assert.throws(()=>siteFrom(f))
})
test('review precedes approval and rejection is terminal',()=>{
  assert.deepEqual(decisions.PENDING_VERIFICATION,['UNDER_REVIEW'])
  assert.equal(decisions.REJECTED,undefined)
  assert.deepEqual(decisions.SUSPENDED,['APPROVED'])
})
