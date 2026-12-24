import test from 'node:test'
import assert from 'node:assert/strict'
import {siteFrom,decisions,doctorDestination,resumeStep,eligibleChoices} from '../src/account/doctorApplication.js'
import {postLoginPath} from '../src/utils/authRoutes.js'

test('locations are exact and name, address and PIN search use the eligible directory',()=>{
  const hospital={name:'Example Centre',id:1,city:'Delhi',locality:'Demo Road',pincode:'110001'}
  const data=[hospital,{...hospital,id:2,city:'New Delhi'}]
  for(const q of ['EXAMPLE','demo road','110001'])assert.deepEqual(eligibleChoices(data,'Delhi',q),[hospital])
  assert.deepEqual(eligibleChoices(data,'','missing'),[])
  assert.equal(eligibleChoices(data,'','Delhi').length,2)
})

test('a missing saved or invited hospital is never appended to current choices',()=>{
  assert.deepEqual(eligibleChoices([{id:1,city:'Delhi'}],'','',2),[])
  assert.equal(resumeStep({status:'DRAFT',draft:{site:{hospitalId:2}},hospitalUnavailable:true}),'hospital')
})

test('verification and the authenticated role take priority over previous URLs',()=>{
  const doctor={role:'DOCTOR'}
  assert.equal(postLoginPath({...doctor,emailVerificationRequired:true},'/profile',true),'/verification-pending')
  assert.equal(postLoginPath(doctor,'/dashboard/admin',true),'/dashboard')
  assert.equal(postLoginPath({role:'PATIENT'},'/doctor/onboarding',true),'/dashboard/patient')
  assert.equal(postLoginPath({role:'HOSPITAL_ADMIN'},null,true),'/dashboard/hospital')
  assert.equal(postLoginPath({role:'SYSTEM_ADMIN'},null,true),'/dashboard/admin')
  assert.equal(postLoginPath({role:'PATIENT'},'/search',true),'/search')
})

test('inactive doctors cannot enter the dashboard or operational profile',()=>{
  for(const url of ['/profile','/dashboard','/dashboard/doctor','/doctor/onboarding']){
    assert.equal(doctorDestination(false,url),'/doctor/onboarding')
    assert.equal(doctorDestination(true,url),url==='/profile'?url:'/dashboard/doctor')
  }
})

test('onboarding resumes at the next unfinished step and corrections keep their hospital',()=>{
  assert.equal(resumeStep({status:'DRAFT'}),'profile')
  assert.equal(resumeStep({status:'DRAFT',draft:{}}),'hospital')
  assert.equal(resumeStep({status:'DRAFT',draft:{site:{hospitalId:42}}}),'documents')
  assert.equal(resumeStep({status:'CHANGES_REQUESTED',draft:{}}),'documents')
})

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
