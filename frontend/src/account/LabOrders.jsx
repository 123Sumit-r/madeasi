import { useState } from 'react'
import { control, panel, primary, secondary, todayIST } from './doctor'
import { Field } from './LabShared'
import { errorStyle, grid, post, title, useLab } from './useLab'
import { label, stamp } from './lab'

export function LabOrders({catalog,plan,tests,setTests}) {
  const [search,setSearch]=useState('')
  if (!catalog.length && !tests.length) return null
  return <details className="rounded-xl border border-teal-200 bg-teal-50/40 p-4" open={tests.length>0 || undefined}>
    <summary className="cursor-pointer font-bold text-teal-900">Recommend Diagnostic Tests ({tests.length})</summary>
    <div className="mt-3 space-y-3">
      <label>Search available tests<input type="search" className={control} value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <div className="max-h-56 space-y-2 overflow-auto">{catalog.filter(t=>[t.name,t.category].join(' ').toLowerCase().includes(search.toLowerCase())).map(t=>
        <label key={t.id} className="block rounded-xl bg-white p-3">
          <input type="checkbox" checked={tests.includes(t.id)} onChange={e=>setTests(e.target.checked?[...tests,t.id]:tests.filter(id=>id!==t.id))}/> <strong>{t.name}</strong> · {t.category} · {t.minutes} min
          <span className="block text-xs text-slate-600">{t.description} {t.preparation}</span>
        </label>)}</div>
      {!!tests.length && <>
        <div className="flex flex-wrap gap-2">{tests.map(id=><button type="button" className={secondary} key={id} onClick={()=>setTests(tests.filter(i=>i!==id))}>{catalog.find(t=>t.id===id)?.name || 'Unavailable'} ×</button>)}</div>
        <Field name="clinicalReason" caption="Clinical reason" value={plan?.reason} required maxLength={1000}/>
        <label className="block">Priority<select className={control} name="priority" defaultValue={plan?.priority}><option value="ROUTINE">Routine</option><option value="URGENT">Urgent</option></select></label>
        <Field name="preparation" caption="Additional preparation instructions" value={plan?.instructions} maxLength={1000}/>
      </>}
    </div>
  </details>
}

export function ReportFollowUp({catalog,plan,tests}) {
  return <div className="space-y-3 text-sm">
    <p>Choose the reports needed for review. Booking opens when each selected report is released.</p>
    {catalog.filter(t=>tests.includes(t.id)).map(t=><label className="block" key={t.id}>
      <input type="checkbox" name="requiredReport" value={t.id} defaultChecked={!plan?.required?.length || plan.required.includes(t.id)}/> Require {t.name}
    </label>)}
    <Field name="reviewReason" caption="Reason for review" required maxLength={500} value={plan?.reviewReason}/>
    <Field name="reviewInstructions" caption="Patient instructions" maxLength={1000} value={plan?.reviewInstructions}/>
    <div className={grid}>
      <Field name="intervalDays" type="number" min={1} max={3650} caption="Days after release (optional)" value={plan?.intervalDays}/>
      <Field name="deadline" type="date" min={todayIST()} caption="Review deadline (optional)" value={plan?.deadline}/>
    </div>
    <p>For earlier review, select a specific date. Pending tests will continue independently.</p>
  </div>
}

export function LabReviews() {
  const {data,error,refresh}=useLab('/reviews')
  const [failure,setFailure]=useState('')
  if (error) return <p role="alert">{error}</p>
  if (!data?.length) return null
  async function decide(e,test) {
    e.preventDefault()
    const form=e.currentTarget
    try {
      setFailure('')
      await post('/reviews/'+test.id,{action:e.nativeEvent.submitter.value,reason:form.elements.reason.value,reportId:test.report_id})
      form.reset()
      refresh()
    } catch (err) {setFailure(err.message)}
  }
  return <details open={data.some(t=>t.flagged_at)} className={panel+' mt-5 space-y-3'}>
    <summary className={title+' cursor-pointer'}>Laboratory reviews · {data.length} tests</summary>
    {failure && <p role="alert" className={errorStyle}>{failure}</p>}
    {data.map(t=><form className="space-y-2 border-t border-slate-200 pt-3 text-xs" onSubmit={e=>decide(e,t)} key={t.id+'-'+t.report_id}>
      <strong>{t.patient} · {t.health_id} · {t.code} · {t.name} · {label(t.status)}</strong>
      {t.flagged_at && <p className="font-bold text-red-800">Urgent · {stamp(t.flagged_at)} · {t.reason} · {t.communication || 'Contact the lab directly'}</p>}
      <Field name="reason" caption="Clinical reason or acknowledgement" required maxLength={500}/>
      <div className="flex flex-wrap gap-2">
        {t.communication && <button className={primary} value="ACK">Acknowledge direct communication</button>}
        {t.follow_status==='WAITING_FOR_REPORT' && <>
          {(t.required || t.status!=='CANCELLED') && <button className={secondary} value={t.required?'REMOVE':'ADD'}>{t.required?'Remove requirement':'Require this report'}</button>}
          <button className={primary} value="EARLIER">Recommend earlier review</button>
        </>}
      </div>
    </form>)}
  </details>
}
