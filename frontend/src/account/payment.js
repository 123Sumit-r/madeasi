import { apiRequest } from '../services/apiClient.js'

export const money = paise => new Intl.NumberFormat('en-IN',{
  style:'currency',currency:'INR',minimumFractionDigits:paise%100?2:0,
}).format(paise/100)

export const method = {RAZORPAY:'Razorpay · Test', CASH:'Cash', EXTERNAL:'External · manual'}
export const endpoint = desk => desk?'/v1/reception/billing':'/v1/billing'
export const send = (path,body)=>apiRequest(path,{method:'POST',body})
export const terms = 'Cancellations and fee changes need hospital review. Refunds require approval. No automatic deductions or guaranteed refunds.'

export function message(row) {
  const messages={
    PENDING:'Please complete your payment to confirm your appointment.',
    PROCESSING:'We are preparing your payment. Check again shortly.',
    AUTHORIZED:'We are verifying your payment. Please do not pay again.',
    SUCCESS:'Payment successful. Your appointment is confirmed.',
    FAILED:'Payment unsuccessful. Please try again.',
    EXPIRED:'Your reserved appointment slot has expired.',
    CAPTURED:row.walk_in?'Payment received. Verify arrival to issue the token.':'Your payment was received. We are checking your appointment confirmation.',
    REVIEW:row.captured_at?'Your payment was received. Please contact billing about your appointment.':'Payment needs review. Contact billing before paying again.',
  }
  if(row.state==='SUCCESS' && row.visit_status!=='CONFIRMED')return 'Payment successful.'
  return messages[row.state] || 'Check Payment History for an update.'
}

export function refundText(r) {
  if(r.refund_pending) return 'Refund pending · '+money(r.refund_pending)
  if(r.refunded===r.fee_paise) return 'Refunded in full'
  if(r.refunded) return 'Partially refunded · '+money(r.refunded)
  if(r.refund_failures) return 'Refund failed · Contact billing'
  if(['EMERGENCY_LEAVE','CANCELLED'].includes(r.review)) return 'Contact the hospital for a refund review. No penalty has been applied.'
  return ''
}

let loading
function loadCheckout() {
  if(window.Razorpay)return Promise.resolve()
  if(!loading) loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://checkout.razorpay.com/v1/checkout.js'
    script.async=true
    script.onload=resolve
    script.onerror=()=>{loading=null;script.remove();reject(new Error('Cannot open Checkout. Resume from Payment History.'))}
    document.head.append(script)
  })
  return loading
}

export const remaining = row => Math.max(0,Math.floor((Date.parse(row.expires_at)-Date.parse(row.now))/1000))
export async function checkout(row,onHold) {
  if(!row.key || !row.orderId)return row
  if(!/^rzp_test_[A-Za-z0-9]+$/.test(row.key) || !/^order_[A-Za-z0-9]+$/.test(row.orderId) ||
     !Number.isSafeInteger(row.fee_paise) || row.fee_paise<=0) {
    throw new Error('Invalid Test Mode order. Check Payment History before trying again.')
  }
  const start=Date.now()
  onHold({...row, start})
  const url=endpoint(row.walk_in)+'/'+row.ref
  await loadCheckout()
  const timeout=remaining(row)-Math.ceil((Date.now()-start)/1000)
  if(timeout<1)return send(url+'/check')
  return new Promise((resolve,reject)=>{
    let handled=false
    // Leave method selection to Standard Checkout. Resume reconciles the existing order first.
    const instance=new window.Razorpay({
      key:row.key,order_id:row.orderId,currency:'INR',amount:row.fee_paise,
      name:'MADEASI',description:'Consultation · Test payment',theme:{color:'#0f766e'},
      timeout,retry:{enabled:false},
      handler:({razorpay_order_id,razorpay_payment_id,razorpay_signature})=>{
        if(handled)return
        handled=true
        send(url+'/verify',{razorpay_order_id,razorpay_payment_id,razorpay_signature}).then(resolve,reject)
      },
      modal:{ondismiss:()=>{
        if(handled)return
        handled=true
        send(url+'/check').then(resolve,reject)
      }},
    })
    instance.on('payment.failed',()=>{
      if(handled)return
      handled=true
      instance.close()
      send(url+'/check').then(resolve,reject)
    })
    instance.open()
  })
}

export async function download(row) {
  const url=URL.createObjectURL(await apiRequest(endpoint(row.desk)+'/'+row.ref+'/receipt',{download:true}))
  const a=document.createElement('a')
  a.href=url
  a.download='MADEASI-MQ-'+row.receipt+'.pdf'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
