import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import Navbar from '../components/Navbar'
import { control, panel, primary, secondary } from './doctor'
import { Details, Field, Filters, TestInfo } from './LabShared'
import { useLab, post, grid, title, errorStyle } from './useLab'
import { matchesLab, labStats, label, stamp } from './lab'

function Editor({report,run,t}) {
  const [rows,setRows]=useState(report?.observations.length?report.observations:[{}])
  const revision=t.state==='RELEASED'
  function save(e) {
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const observations=rows.map((_,i)=>Object.fromEntries(['parameter','value','unit','reference'].map(k=>[k,data.get(k+i)])))
      .filter(row=>Object.values(row).some(Boolean))
    run('DRAFT',{reason:data.get('reason'),remarks:data.get('remarks'),observations})
  }
  return <form onSubmit={save} className="space-y-3 rounded-2xl border border-slate-200 p-4">
    <h4 className={title}>{revision?'Prepare revised report':'Report draft'}</h4>
    {revision && <Field name="reason" caption="Reason for revision" required/>}
    {rows.map((row,i)=><div key={i} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {['parameter','value','unit','reference'].map(k=><Field key={k} name={k+i} caption={label(k)} value={row[k]}/>)}
    </div>)}
    <button type="button" className={secondary} onClick={()=>setRows([...rows,{}])}>Add parameter</button>
    <label className="block">Laboratory remarks<textarea name="remarks" className={control} defaultValue={report?.remarks} maxLength={3000}/></label>
    <button className={primary}>Save draft</button>
  </form>
}

function Work({t,staff,refresh}) {
  const path='/tests/'+t.id
  const report=useLab(t.report_id?'/reports/'+t.report_id:null)
  const history=useLab(path+'/events')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(false)
  const [reason,setReason]=useState('')
  const canVerify=staff.verifier && t.author!==staff.user
  const released=t.status==='REPORT_AVAILABLE'
  const draft=t.state==='DRAFT' && t.author===staff.user
  async function run(action,extra={}) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (action==='UPLOAD') await post(path+'/reports/'+t.report_id+'/files',extra)
      else await post(path,{action,verified:false,reportId:t.report_id,reason,...extra})
      setRevision(false)
      setReason('')
      refresh()
      report.refresh()
      history.refresh()
    } catch(e) {setError(e.message)}
    finally {setBusy(false)}
  }
  function button(action,text) {
    return <button type="button" className={secondary} onClick={()=>run(action)}>{text}</button>
  }
  return <fieldset disabled={busy} className="min-w-0 space-y-4 border-t border-slate-200 pt-4">
    {t.status==='RECOMMENDED' && <form className={grid} onSubmit={e=>{
      e.preventDefault()
      run('REGISTERED',{verified:true,healthId:e.currentTarget.elements.healthId.value.trim()})
    }}>
      <Field name="healthId" caption="Confirm patient Health ID" required autoComplete="off"/>
      <label className="self-center"><input type="checkbox" required/> I verified the actual patient’s identity in person</label>
      <button className={primary}>Accept and register</button>
    </form>}
    {t.status==='REGISTERED' && t.sample && button('SAMPLE_COLLECTED','Record sample collection')}
    {(t.status==='SAMPLE_COLLECTED' || (t.status==='REGISTERED' && !t.sample)) && button('IN_PROGRESS',t.sample?'Start processing':'Start procedure')}
    {t.cancellation && <p>Cancellation · {t.cancellation}</p>}
    {t.status!=='CANCELLED' && <>
      {!released && <form className={grid} onSubmit={e=>{
        e.preventDefault()
        const values=new FormData(e.currentTarget)
        run('ESTIMATE',{expected:values.get('expected') || null,minutes:Number(values.get('minutes')) || null})
      }}>
        <Field name="expected" caption="New estimate (IST)" type="datetime-local"/>
        <Field name="minutes" caption="Or minutes from now" type="number" min={1} max={525600}/>
        <button className={secondary+' self-end'}>Update estimate</button>
      </form>}
      {report.data && <Details report={report.data}/>}
      {report.error && <p role="alert">{report.error}</p>}
      {t.state==='RELEASED' && !revision && <button type="button" className={secondary} onClick={()=>setRevision(true)}>Create revision</button>}
      {(!t.report_id && t.status==='IN_PROGRESS' || (revision || draft) && report.data) &&
        <Editor key={t.report_id} t={t} report={report.data} run={run}/>}
      {draft && <div className="flex flex-wrap items-end gap-3">
        <form className="min-w-0 space-y-2" onSubmit={e=>{e.preventDefault();run('UPLOAD',new FormData(e.currentTarget))}}>
          <Field caption="Static PDF, PNG or JPEG · 5 MB per file" type="file" accept=".pdf,.jpg,.jpeg,.png" required name="file"/>
          <button className={secondary}>Attach file</button>
        </form>
        {button('SUBMIT','Submit for verification')}
      </div>}
      {t.flagged_at && <p className="rounded-xl bg-red-50 p-3 font-bold text-red-800">Urgent · {t.acknowledged_at?'Acknowledged '+stamp(t.acknowledged_at):t.communicated_at?'Awaiting acknowledgement':'Contact the clinician directly using the hospital protocol. Record the contact below.'}</p>}
      <label className="block text-xs font-semibold">Reason for delay, cancellation, correction or escalation · Direct communication details
        <input className={control} value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)}/>
      </label>
      <div className="flex flex-wrap gap-2">
        {!released && (!t.state || t.state==='DRAFT') && button('CANCEL','Cancel test')}
        {canVerify && t.state==='SUBMITTED' && <>{button('RETURN','Return for correction')}{button('VERIFY','Verify report')}</>}
        {canVerify && t.state==='VERIFIED' && t.verifier===staff.user && button('RELEASE','Release report')}
        {canVerify && ['VERIFIED','RELEASED'].includes(t.state) && !t.flagged_at && button('FLAG','Flag urgent result')}
        {canVerify && t.flagged_at && !t.communicated_at && button('COMMUNICATE','Record direct communication')}
      </div>
    </>}
    {error && <p className={errorStyle} role="alert">{error}</p>}
    <details><summary className="cursor-pointer font-bold">Status and estimate history</summary>
      {history.data?.map(e=><p className="mt-2 text-xs" key={e.id}>{stamp(e.occurred_at)} · {label(e.event)} · {e.actor?'User #'+e.actor:'System'} · Estimate {stamp(e.expected_at)} {e.reason}</p>)}
    </details>
  </fieldset>
}

export default function LabDashboard() {
  const [filters,set]=useState({})
  const [phone,setPhone]=useState('')
  const [selected,select]=useState()
  const {data,error,refresh}=useLab(phone?'/queue/search':'/queue',phone)
  const tests=data?.tests || []
  const results=tests.filter(t=>matchesLab(t,filters))
  return <div className="min-h-screen bg-slate-50 text-slate-800">
    <Navbar/>
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold text-[#123B70]"><FlaskConical className="mr-2 inline text-teal-700"/>Laboratory</h1>
          <p className="mt-1 text-sm">{data?.staff.name} · {data?.staff.verifier?'Authorized verifier':'Technician'} · All times IST</p></div>
        <button className={secondary} onClick={refresh}>Refresh</button>
      </div>
      {error && <p className={errorStyle} role="alert">{error} {phone && <button className={secondary} onClick={()=>setPhone('')}>Show all tests</button>}</p>}
      {!error && !data && <p role="status">Loading requests…</p>}
      {data && <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {labStats(tests).map(([key,value])=><div key={key} className={panel+' font-medium text-slate-600'}>{key}
            <strong className="mt-1 block text-2xl text-teal-800">{value}</strong></div>)}
        </div>
        <section className={panel+' space-y-4'}>
          <h2 className={title}>Diagnostic requests · {results.length} tests</h2>
          <details className="space-y-3 rounded-xl border border-slate-200 p-3" open={!!phone || Object.values(filters).some(Boolean) || undefined}>
          <summary className="cursor-pointer text-sm font-bold text-teal-800">Search and filter requests</summary>
          <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();setPhone(e.currentTarget.elements.phone.value.trim())}}>
            <Field caption="Registered mobile number" name="phone" type="tel" value={phone}/>
            <button className={secondary}>Find by mobile</button>
            {phone && <button className={secondary} type="button" onClick={()=>setPhone('')}>Clear mobile</button>}
          </form>
          <Filters tests={tests} filters={filters} set={set} staff/>
          </details>
          {!results.length && <p>No requests match this view.</p>}
          {results.map(t=><article className="space-y-3 rounded-2xl border border-slate-200 p-4 wrap-anywhere" key={t.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><strong>{t.patient} · {t.age===0?'Under 1 year':t.age!=null?t.age+' yrs':'Age unavailable'}</strong>
                <p className="text-xs text-slate-600">{t.health_id} · Visit #{t.appointment_id}</p></div>
              <strong className={t.priority==='URGENT' || (t.flagged_at && !t.acknowledged_at)?'text-red-700':'text-teal-800'}>{t.priority} {t.flagged_at && !t.acknowledged_at && '· Escalated'}</strong>
            </div>
            <TestInfo test={t}/>
            <p>Clinical reason · {t.reason}</p>
            {t.state && <p>Report v{t.version} · {label(t.state)}</p>}
            <button className={primary} aria-expanded={selected===t.id} onClick={()=>select(selected===t.id?null:t.id)}>{selected===t.id?'Close':'Manage test'}</button>
            {selected===t.id && <Work t={t} staff={data.staff} refresh={refresh}/>}
          </article>)}
        </section>
      </>}
    </main>
  </div>
}
