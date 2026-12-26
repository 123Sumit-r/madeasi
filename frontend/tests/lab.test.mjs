import test from 'node:test'
import assert from 'node:assert/strict'
import {day,groupFor,labOrder,labStats,matchesLab} from '../src/account/lab.js'
import {postLoginPath} from '../src/utils/authRoutes.js'

const t={name:'Synthetic',ordered_at:'2026-12-25T19:30:00Z',status:'REGISTERED',sample:true,
  patient:'Example',health_id:'ABC',code:'DX-A',priority:'URGENT',delayed:true}

test('technicians enter the laboratory regardless of a stored doctor route',()=>{
  assert.equal(postLoginPath({role:'LAB_TECHNICIAN'},'/dashboard/doctor',true),'/dashboard/lab')
})
test('IST order date and composite filters',()=>{
  assert.equal(day(t.ordered_at),'2026-12-26')
  assert.ok(matchesLab(t,{search:'abc',from:'2026-12-26',priority:'URGENT',availability:'Delayed'}))
  assert.ok(!matchesLab(t,{to:'2026-12-25'}))
  assert.ok(!matchesLab(t,{availability:'Released'}))
})
test('distinct request counters and independent delays',()=>{
  const stats=Object.fromEntries(labStats([t,t]))
  assert.equal(stats['Urgent requests'],1)
  assert.equal(stats['Sample collection pending'],2)
  assert.equal(stats['Delayed reports'],2)
})
test('only released tests belong to completed reports',()=>{
  for(const status of ['REGISTERED','SAMPLE_COLLECTED','IN_PROGRESS','AWAITING_VERIFICATION'])
    assert.equal(groupFor({status}),1)
  assert.equal(groupFor({status:'REPORT_AVAILABLE'}),2)
  assert.equal(groupFor({status:'CANCELLED'}),0)
})
test('report-based reviews need a subset and do not invent a deadline',()=>{
  const form=new FormData()
  assert.equal(labOrder(form,[],false),null)
  assert.throws(()=>labOrder(form,[1],true))
  form.append('requiredReport','1')
  const result=labOrder(form,[1,2],true)
  assert.deepEqual(result.required,[1])
  assert.equal(result.intervalDays,null)
  assert.equal(result.deadline,null)
  assert.deepEqual(labOrder(form,[1,2],false).required,[])
})
