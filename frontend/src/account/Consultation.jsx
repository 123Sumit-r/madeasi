import { useEffect, useState } from 'react'
import { ClipboardCheck, HeartPulse, LockKeyhole } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { dashboard, onRefresh } from '../services/live'
import { primary, secondary, control, panel, todayIST, visitNames } from './doctor'
import { SelfReported, Timeline, Summary } from './MedicalHistory'
import { buildNote, measurements, noteFields, needed, sharingLabel, visitPath } from './medical'

const title='text-lg font-bold text-[#123B70]'
const grid='grid gap-4 sm:grid-cols-2'
const actions='flex flex-wrap items-center gap-3'
const errorStyle='rounded-xl bg-red-50 p-3 font-medium text-red-800'
function failure(e){
  if(e.validationErrors)return Object.entries(e.validationErrors).map(([key,value])=>key+' '+value).join(' · ')
  return e.status===403?'Access denied. Check the active hospital and verification status.':e.message
}

function SharedRecords({url,initial}){
  const [access,setAccess]=useState(initial)
  const [records,setRecords]=useState()
  const [error,setError]=useState('')
  const [refresh,retry]=useState(0)
  const [busy,setBusy]=useState(false)
  const status=sharingLabel(access)
  useEffect(()=>{
    let sequence=0
    const check=async()=>{
      const current=++sequence
      try{
        const result=await apiRequest(url+'/access')
        if(current!==sequence)return
        setAccess(result)
        setError('')
        if(sharingLabel(result)!=='GRANTED')setRecords(null)
      }catch{
        if(current===sequence){
          setRecords(null)
          setAccess({})
          setError('Access could not be verified.')
        }
      }
    }
    const stop=onRefresh(dashboard,check)
    if(refresh)check()
    return ()=>{sequence++;stop()}
  },[url,refresh])
  useEffect(()=>{
    if(access.access!=='GRANTED')return
    const timer=setTimeout(()=>{
      setRecords(null)
      setAccess({access:'EXPIRED'})
    },Math.max(0,Date.parse(access.expires_at)-Date.now()))
    return ()=>clearTimeout(timer)
  },[access])
  async function action(){
    setBusy(true)
    try{
      if(status==='GRANTED')setRecords(await apiRequest(url+'/history'))
      else await apiRequest(url+'/request',{method:'POST'})
      retry(n=>n+1)
    }catch(e){setRecords(null);setError(failure(e))}finally{setBusy(false)}
  }
  return <section className="space-y-3 rounded-xl border border-teal-200 p-4">
    <h3 className={title}><LockKeyhole size={18} className="mr-2 inline"/>Previous medical history</h3>
    <p>{{NOT_REQUESTED:'The patient must approve access to previous summaries across hospitals.',
      REQUESTED:'Request sent. Waiting for the patient to approve.',REVOKED:'The patient withdrew access.',
      EXPIRED:'Access expired.',GRANTED:'The patient granted temporary access for this visit.'}[status]}</p>
    <div className={actions}>
      {['NOT_REQUESTED','GRANTED'].includes(status)&&<button disabled={busy} className={secondary} onClick={action}>
        {status==='GRANTED'?'View shared history':'Request history access'}</button>}
      <button className="font-bold text-teal-800" onClick={()=>retry(n=>n+1)}>Check access</button>
    </div>
    {error&&<p role="alert" className={errorStyle}>{error}</p>}
    {records&&status==='GRANTED'&&<Timeline records={records}/>}
  </section>
}

function Editor({url,chart,onComplete}){
  const [note,setNote]=useState(chart.draft||{complaint:chart.chief_complaint})
  const [revision,setRevision]=useState(chart.revision)
  const [review,setReview]=useState(false)
  const [error,setError]=useState('')
  const [saved,setSaved]=useState(!!chart.draft)
  const [busy,setBusy]=useState(false)
  async function save(e){
    e.preventDefault()
    const reviewing=e.nativeEvent.submitter?.value==='review'
    const form=new FormData(e.currentTarget)
    setError('');setBusy(true)
    try{
      const details=buildNote(form)
      if(reviewing&&needed.some(key=>!details[key]))throw Error('Enter a chief complaint, diagnosis and treatment summary to review.')
      const next=await apiRequest(url+'/draft?revision='+revision,{method:'PUT',body:details})
      setRevision(next);setNote(details);setSaved(true);setReview(reviewing)
      if(reviewing)document.getElementById('visit-editor')?.scrollIntoView()
    }catch(err){setError(failure(err))}finally{setBusy(false)}
  }
  async function complete(){
    if(!window.confirm('Complete this consultation and release the patient summary? Corrections must be appended separately.'))return
    setBusy(true);setError('')
    try{
      await apiRequest(url+'/complete?revision='+revision,{method:'POST'})
      onComplete()
    }catch(e){setError(failure(e))}finally{setBusy(false)}
  }
  function textField(key){
    return <label className={'block min-w-0 font-semibold '+(key==='patientNotes'?'sm:col-span-2':'')} key={key}>
      {noteFields[key]||'Private clinical notes'}{needed.includes(key)?' *':''}
      <textarea className={control} name={key} defaultValue={note[key]||''} maxLength={2000} rows={3}/>
    </label>
  }
  return <section id="visit-editor" className="scroll-mt-20 space-y-4">
    {review?<div className="space-y-4">
      <h3 className={title}><ClipboardCheck className="mr-2 inline"/>Review patient summary</h3>
      <Summary note={note}/>
      {note.privateNotes&&<div className="rounded-xl bg-slate-100 p-4">
        <strong>Private notes · Excluded from the patient summary</strong><p>{note.privateNotes}</p>
      </div>}
      <div className={actions}>
        <button className={secondary} disabled={busy} onClick={()=>setReview(false)}>Edit draft</button>
        <button className={primary} disabled={busy} onClick={complete}>Complete consultation</button>
      </div>
    </div>:<form onSubmit={save} onChange={()=>setSaved(false)}>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <h3 className={title}>Consultation record</h3>
        <p>Fields marked * are required to complete. The patient will see these entries except private notes.</p>
        <div className={grid}>{['complaint','symptoms','observations'].map(textField)}</div>
        <div className="space-y-3 rounded-xl bg-slate-50 p-4">
          <h4 className="font-bold text-[#123B70]"><HeartPulse size={19} className="mr-2 inline"/>Vital signs · Optional</h4>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Object.entries(measurements).map(([key,[label,unit,min,max,step]])=><label key={key} className="min-w-0 text-xs font-bold">
              {label} ({unit})<input type="number" name={key} defaultValue={note[key]??''} min={min} max={max} step={step} className={control}/>
            </label>)}
          </div>
        </div>
        <div className={grid}>
          {['assessment','diagnosis','treatment','advice','followUp'].map(textField)}
          <label className="min-w-0 font-semibold">Recommended follow-up date
            <input type="date" name="followUpDate" defaultValue={note.followUpDate||''} min={todayIST()} className={control}/></label>
          {textField('patientNotes')}
        </div>
        <div className="rounded-xl bg-slate-100 p-4">{textField('privateNotes')}
          <p className="mt-1 text-xs">Excluded from patient and shared history.</p>
        </div>
        <div className={actions}>
          <button type="submit" className={secondary} value="save">Save draft</button>
          <button type="submit" className={primary} value="review">Review summary</button>
          {saved&&<span role="status" className="font-bold text-teal-800">Draft saved</span>}
        </div>
      </fieldset>
    </form>}
    {busy&&<p role="status">Saving…</p>}
    {error&&<p className={errorStyle} role="alert">{error}</p>}
  </section>
}

export function Consultation({id,onClose,onComplete,children}){
  const url=visitPath+id
  const [chart,setChart]=useState()
  const [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    document.getElementById('consultation')?.scrollIntoView()
    apiRequest(url).then(data=>{if(active)setChart(data)}).catch(e=>{if(active)setError(failure(e))})
    return ()=>{active=false}
  },[url])
  return <section id="consultation" className={panel+' mt-6 scroll-mt-20 space-y-5 wrap-anywhere text-slate-700'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-extrabold text-[#123B70]">Consultation in progress</h2>
      <button className={secondary} onClick={()=>{if(window.confirm('Close the workspace? Only saved changes will be kept.'))onClose()}}>Close workspace</button>
    </div>
    {error?<p role="alert" className={errorStyle}>{error}</p>:!chart?<p role="status">Loading consultation…</p>:<>
      <div className="space-y-1 rounded-2xl bg-gradient-to-r from-[#123B70] to-teal-700 p-5 text-white">
        <h3 className="text-xl font-bold">{chart.full_name} · {chart.age} years</h3>
        <p>Health ID · {chart.madeasi_health_id} · {chart.gender}</p>
        <p>{chart.hospital} · {visitNames[chart.appointment_type]} · Token #{chart.token_number}</p>
        <p>{chart.appointment_date} · {chart.slot_time?.slice(0,5)||'Walk-in'} IST</p>
        <p>Reported at booking · {chart.chief_complaint||'Not provided'}</p>
      </div>
      <SelfReported profile={chart}/>
      <SharedRecords url={url} initial={chart}/>
      <Editor url={url} chart={chart} onComplete={onComplete}/>
      <details><summary className="cursor-pointer font-bold text-teal-800">Diagnostic orders</summary>{children}</details>
    </>}
  </section>
}

export function Amendment({visit}){
  const [error,setError]=useState('')
  const [done,setDone]=useState(false)
  const [busy,setBusy]=useState(false)
  async function submit(e){
    e.preventDefault()
    if(!window.confirm('Append this correction to the patient summary? The original record will remain unchanged.'))return
    const body=Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true);setError('')
    try{
      await apiRequest(visitPath+visit.id+'/amendments',{method:'POST',body})
      setDone(true)
    }catch(err){setError(failure(err))}finally{setBusy(false)}
  }
  return <details className="w-full">
    <summary className="cursor-pointer font-bold text-teal-800">Amend record</summary>
    {done?<p role="status">Correction appended to the original record.</p>:
    <form onSubmit={submit} className="mt-3 space-y-3">
      <p>Appointment #{visit.id} · Patient #{visit.patientId}. Both entries will be visible to the patient.</p>
      <label className="block">Reason for correction<input name="reason" required maxLength={500} className={control}/></label>
      <label className="block">Correction<textarea name="correction" required maxLength={2000} className={control}/></label>
      <button className={primary} disabled={busy}>Append correction</button>
      {error&&<p role="alert" className={errorStyle}>{error}</p>}
    </form>}
  </details>
}
