import test from 'node:test'
import assert from 'node:assert/strict'
import { checkout, message, money, refundText, remaining } from '../src/account/payment.js'

test('INR display preserves integer paise',()=>{
  assert.equal(money(50000),'₹500')
  assert.equal(money(50001),'₹500.01')
  assert.equal(money(0),'₹0')
})

test('Checkout refuses live keys, invalid orders and unsafe amounts before loading the SDK',async()=>{
  const sample={key:'rzp_test_example',orderId:'order_example',fee_paise:50000}
  for(const override of [{key:'rzp_live_example'},{orderId:'other'},{fee_paise:0},{fee_paise:1.1}]) {
    await assert.rejects(checkout({...sample,...override},()=>assert.fail('Unexpected reservation')),/Invalid Test Mode order/)
  }
})

test('an incomplete payment or unverified visit never announces appointment success',async()=>{
  for(const state of ['PENDING','PROCESSING','AUTHORIZED','CAPTURED','FAILED','EXPIRED','REVIEW']) {
    const row={state}
    assert.doesNotMatch(message(row),/appointment is confirmed/)
    assert.equal(await checkout(row,()=>assert.fail('Checkout attempted without order details')),row)
  }
  assert.match(message({state:'SUCCESS',visit_status:'CONFIRMED'}),/appointment is confirmed/)
  assert.doesNotMatch(message({state:'SUCCESS',visit_status:'CANCELLED'}),/appointment is confirmed/)
  assert.match(message({state:'CAPTURED',walk_in:true}),/Verify arrival/)
})

test('pending and unsuccessful refunds remain distinct from completed refunds',()=>{
  const row={fee_paise:50000}
  assert.match(refundText({...row,refund_pending:10000}),/pending/)
  assert.match(refundText({...row,refund_failures:1}),/failed/)
  assert.match(refundText({...row,refunded:10000}),/Partially refunded/)
  assert.match(refundText({...row,refunded:50000}),/Refunded in full/)
})

test('reservation countdown uses server time and clamps expired times',()=>{
  const now='2026-01-01T10:00:00Z'
  assert.equal(remaining({now,expires_at:'2026-01-01T15:40:00+05:30'}),600)
  assert.equal(remaining({now,expires_at:'2026-01-01T15:29:59+05:30'}),0)
})
