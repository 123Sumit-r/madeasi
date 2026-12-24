import test from 'node:test'
import assert from 'node:assert/strict'
import {readPlan,previewPlan,prescriptionList} from '../src/account/prescription.js'
import {apiRequest} from '../src/services/apiClient.js'

test('binary downloads use bearer authorization without requesting only JSON',async t=>{
  t.mock.method(globalThis,'fetch',async (url,{headers})=>{
    assert.equal(headers.Authorization,'Bearer mock')
    assert.equal(headers.Accept,'*/*')
    return new Response('synthetic',{headers:{'Content-Type':'application/pdf'}})
  })
  const blob=await apiRequest('/v1/consultations/prescriptions/1/pdf',{download:true,token:'mock'})
  assert.equal(blob.type,'application/pdf')
})

test('no prescription is the default and review excludes private notes',()=>{
  const form=new FormData()
  assert.equal(readPlan(form),null)
  form.set('rx-enabled','yes')
  form.set('rx-instructions','Synthetic only')
  const note={diagnosis:'Test',advice:'Example',followUpDate:'2026-12-30',privateNotes:'Private'}
  const rx=previewPlan(readPlan(form),note)
  assert.equal(rx.diagnosis,note.diagnosis)
  assert.equal(rx.followUpDate,note.followUpDate)
  assert.equal(rx.privateNotes,undefined)
  assert.equal(rx.medicines.length,0)
})
test('incomplete rows can be drafted but cannot pass review',()=>{
  const form=new FormData()
  form.set('rx-enabled','yes')
  form.set('rx-row','1')
  form.set('rx-1-name','Synthetic')
  const rx=readPlan(form)
  assert.equal(rx.medicines[0].name,'Synthetic')
  assert.throws(()=>previewPlan(rx,{diagnosis:'Synthetic'}))
})
test('versions sort by issue time with inclusive India date and provider filters',()=>{
  const document={visit:{appointment:12,doctor:'Dr Test',hospital:'A'},plan:{medicines:[{name:'Synthetic'}]}}
  const records=[{prescriptions:[{id:1,issued:'2026-12-23T18:00:00Z',document},{id:2,issued:'2026-12-23T19:00:00Z',document}]}]
  assert.deepEqual(prescriptionList(records).map(v=>v.rx.id),[2,1])
  assert.equal(prescriptionList(records,{q:'synthetic',hospital:'A',doctor:'Dr Test',from:'2026-12-24',to:'2026-12-24'}).length,1)
  assert.equal(prescriptionList(records,{hospital:'B'}).length,0)
})
