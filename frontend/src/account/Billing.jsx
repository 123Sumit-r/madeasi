import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../services/apiClient'
import { control, primary, secondary, todayIST } from './doctor'
import { money, method, message, refundText, endpoint, send, checkout, remaining, download, terms } from './payment'

export function Countdown({hold}) {
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[])
  const seconds=Math.max(0,remaining(hold)-Math.floor((now-hold.start)/1000))
  return <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{seconds?
    <>Your appointment slot is reserved while you complete payment. <b>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</b></>:
    'Your reserved appointment slot has expired. Check Payment History before paying again.'}</p>
}

export function Fee({quote}) {
  if(!quote)return <p>Checking the consultation fee…</p>
  if(quote.error)return <p role="alert">{quote.error}</p>
  return <div className="space-y-1 border-t border-teal-200 pt-2 text-sm">
    <p className="flex justify-between">Consultation fee <span>{money(quote.feePaise)}</span></p>
    <p className="flex justify-between">Additional charges <span>₹0</span></p>
    <p className="flex justify-between font-bold">Total payable <span>{money(quote.feePaise)}</span></p>
    {quote.feePaise===0?<strong>No payment required.</strong>:<>
      <p>{terms}</p>
      <p className="font-semibold text-teal-900">{quote.enabled?'Razorpay Test Mode · No real money.':'Online payment is unavailable. Contact the hospital.'}</p>
    </>}
  </div>
}

function Summary({rows}) {
  const paid=rows.filter(r=>r.captured_at)
  const sum=(items,key='fee_paise')=>items.reduce((s,r)=>s+r[key],0)
  const gross=sum(paid), refunded=sum(rows,'refunded')
  const stats={
    'Collected today':sum(paid.filter(r=>r.day===todayIST())),
    ...Object.fromEntries(Object.entries(method).map(([key,label])=>[label,sum(paid.filter(r=>r.method===key))])),
    Pending:sum(rows.filter(r=>['AUTHORIZED','PENDING','PROCESSING'].includes(r.state))),
    Failed:sum(rows.filter(r=>r.state==='FAILED')),
    Refunded:refunded,'Pending refunds':sum(rows,'refund_pending'),'Net collections':gross-refunded,
  }
  return <>
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-3">{Object.entries(stats).map(([label,value])=>
      <div className="rounded-xl bg-slate-50 p-3" key={label}><dt>{label}</dt><dd className="font-bold text-[#123B70]">{money(value)}</dd></div>)}</dl>
    <p>Filtered collections by original payment date, including test payments. Bank settlements are unverified.</p>
  </>
}

function Approval({row,run}) {
  const [requestId]=useState(()=>crypto.randomUUID())
  const balance=row.fee_paise-row.refunded
  if(!row.gateway_payment || !balance || row.refund_pending || !['CANCELLED','EMERGENCY_LEAVE','NO_SHOW','Confirmation unavailable','Arrival not completed'].includes(row.review))return null
  return <details><summary className="cursor-pointer font-bold">Review refund · {money(balance)} available</summary>
    <form className="space-y-2" onSubmit={e=>{
      e.preventDefault()
      const form=new FormData(e.currentTarget)
      const amount=Math.round(Number(form.get('amount'))*100)
      run(()=>send(endpoint(false)+'/'+row.ref+'/refund',{requestId,amount,reason:form.get('reason'),approved:true}))
    }}>
      <label>Refund in INR<input name="amount" type="number" className={control} min="0.01" max={balance/100} step="0.01" required/></label>
      <label>Approval reference and reason<input name="reason" className={control} required maxLength="200"/></label>
      <label className="block"><input type="checkbox" required/> I have owner approval for this amount</label>
      <button className={primary}>Submit test refund</button>
    </form>
  </details>
}

export function Billing({site,system=false,desk=false,refresh,onChange,onOrders}) {
  const admin=system || !!site
  const [data,setData]=useState()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [hold,setHold]=useState()
  const [filters,setFilters]=useState({})
  const base=endpoint(desk)
  const load=useCallback(async signal=>{
    const result=await apiRequest(base+(site?'?hospital='+site:''),{signal})
    if(!signal?.aborted) {setData(result);setError('');onOrders?.(result.orders)}
  },[base,site,onOrders])
  useEffect(()=>{
    const controller=new AbortController()
    const initial=setTimeout(()=>load(controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message)}),0)
    return ()=>{clearTimeout(initial);controller.abort()}
  },[load,refresh])
  async function run(fn) {
    if(busy)return
    setBusy(true)
    try {
      const result=await fn()
      await load()
      if(result?.state==='SUCCESS' && !admin) {
        if(desk) onChange?.()
        else window.location.reload()
      }
    } catch(e){setError(e.message)}
    finally {setBusy(false);setHold(null)}
  }
  const all=data?.orders || []
  const rows=all.filter(r=>Object.entries(filters).every(([k,v])=>!v || String(r[k])===v))
  const filter=(k,label,values)=> <label>{label}
    {values?<select className={control} onChange={e=>setFilters({...filters,[k]:e.target.value})}>
      <option value="">All</option>{[...new Set(values)].map(v=><option key={v} value={v}>{method[v] || v}</option>)}
    </select>:<input type={k==='day'?'date':'search'} className={control} onChange={e=>setFilters({...filters,[k]:e.target.value.trim().replace(/^MQ-/,'')})}/>}
  </label>
  return <details id="billing" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-sm">
    <summary className="cursor-pointer text-base font-bold text-[#123B70]">{system?'Payment monitoring':site?'Hospital billing':desk?'Walk-in billing & receipts':'Payment History'}
      {all.some(r=>r.state==='CAPTURED'||r.reserved) && ' · Payment to check'}</summary>
    <fieldset disabled={busy} className="mt-4 min-w-0 space-y-3">
      <button className={secondary} onClick={()=>run(()=>Promise.resolve())}>Refresh payments</button>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      {hold && <Countdown hold={hold}/>}
      {admin && data && <>
        <p>Razorpay Test Mode · {data.enabled?'Configured':'Disabled or missing credentials'}</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {system && filter('hospital','Hospital',all.map(r=>r.hospital))}
          {filter('day','Date · IST')}{filter('doctor','Doctor',all.map(r=>r.doctor))}
          {filter('method','Payment method',Object.keys(method))}{filter('state','Status',all.map(r=>r.state))}
          {filter('appointment_id','Appointment ID')}{filter('receipt','Receipt number')}{filter('gateway_payment','Razorpay payment ID')}
        </div>
        <Summary rows={rows}/>
        {system && <>
          {[...new Set(rows.map(r=>r.hospital_id))].map(id=>{
            const group=rows.filter(r=>r.hospital_id===id)
            return <details key={id}><summary>{group[0].hospital} · #{id}</summary><Summary rows={group}/></details>
          })}
          <p>Webhook issues {data.webhooks.length} · Missing payments {data.missing.length} · Failed attempts {rows.reduce((n,r)=>n+r.failed_attempts,0)} · Refund failures {rows.reduce((n,r)=>n+r.refund_failures,0)}</p>
          {['webhooks','missing','refunds','audit'].map(k=><details key={k}><summary className="capitalize">{k}</summary>
            {data[k].map((r,i)=><p className="wrap-anywhere border-b py-1" key={i}>{Object.values(r).join(' · ')}</p>)}</details>)}
        </>}
      </>}
      {data && !rows.length && <p>No payments to show.</p>}
      {rows.map(r=>{
        const url=base+'/'+r.ref
        const resume=!admin && r.reserved && ['PENDING','FAILED'].includes(r.state)
        return <article key={r.ref} className="space-y-2 rounded-xl border border-slate-200 p-3 wrap-anywhere">
          <div className="flex flex-wrap justify-between gap-1 font-bold text-[#123B70]">
            <span>{r.doctor} · {r.hospital}</span><span>{r.captured_at?'Paid ':'Due '}{money(r.fee_paise)}</span>
          </div>
          <p>{r.patient && r.patient+' · '}{r.visit_date} · {r.slot.slice(0,5)} IST · {method[r.method]}</p>
          {r.appointment_id && <p>Appointment #{r.appointment_id} {r.queue_token && ' · Virtual Token '+r.queue_token} · Receipt MQ-{r.receipt}</p>}
          <p className="font-semibold text-teal-800">{message(r)} {refundText(r)}</p>
          {r.refund_history && <details><summary>Refund history</summary>{r.refund_history}</details>}
          {admin && <p>{r.ref} · {r.gateway_payment} · {r.state} · {r.review} · Failed attempts {r.failed_attempts} · Refund failures {r.refund_failures}</p>}
          {resume && <p>{terms}</p>}
          <div className="flex flex-wrap gap-2">
            {r.receipt && !system && <button className={secondary} onClick={()=>run(()=>download({...r,desk}))}>Download Receipt</button>}
            {r.method==='RAZORPAY' && (admin || r.state!=='SUCCESS' || r.review || r.refund_pending>0) &&
              <button className={secondary} onClick={()=>run(()=>send(url+'/check'))}>Check payment</button>}
            {resume && <button className={primary} onClick={()=>run(async()=>checkout(await send(url+'/check?resume=true'),setHold))}>Resume payment</button>}
            {desk && r.state==='CAPTURED' && r.reserved && <button className={primary} onClick={()=>run(()=>send(url+'/admit',{verified:true}))}>I verified arrival · Issue token</button>}
          </div>
          {system && data?.refundsEnabled && <Approval key={r.refunded+'-'+r.refund_failures} row={r} run={run}/>}
        </article>
      })}
    </fieldset>
  </details>
}
