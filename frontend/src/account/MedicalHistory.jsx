import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PrescriptionView } from './Prescriptions'
import { CalendarDays, ClipboardList, FileHeart, LockKeyhole, Search, Stethoscope } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { primary, secondary, panel, control } from './doctor'
import { matches, measurements, noteFields, sharingLabel, visitPath } from './medical'

const heading='text-lg font-extrabold text-[#123B70]'
const date=value=>new Date(value).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})
const time=value=>new Date(value).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST'

export function SelfReported({profile}) {
  const fields={blood_group:'Blood group',allergies_summary:'Known allergies',chronic_conditions:'Existing conditions',
    current_medications:'Current medications',previous_surgeries:'Previous surgeries',family_history:'Family history'}
  return <div className="rounded-2xl bg-slate-50 p-4">
    <h3 className="font-bold text-[#123B70]">Patient-reported information</h3>
    <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Object.entries(fields).map(([key,title])=><div className="min-w-0" key={key}>
        <dt className="text-xs font-semibold text-slate-500">{title}</dt>
        <dd className="mt-1 whitespace-pre-wrap">{profile[key] && profile[key]!=='UNKNOWN'?profile[key]:'Not provided'}</dd>
      </div>)}
    </dl>
  </div>
}

export function Summary({note}) {
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      {Object.entries(measurements).map(([key,[label,unit]])=>note[key]!=null &&
        <span className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-[#123B70]" key={key}>{label} <b>{note[key]} {unit}</b></span>)}
    </div>
    <dl className="grid gap-4 sm:grid-cols-2">
      {Object.entries(noteFields).map(([key,title])=>note[key]&&<div key={key}>
        <dt className="text-xs font-bold text-slate-500">{title}</dt>
        <dd className="mt-1 whitespace-pre-wrap">{note[key]}</dd>
      </div>)}
    </dl>
    {note.followUpDate&&<p className="flex items-center gap-2 rounded-xl bg-teal-50 p-3 font-bold text-teal-900">
      <CalendarDays size={18}/>Recommended follow-up · {date(note.followUpDate)}</p>}
  </div>
}

export function Timeline({records}) {
  const [filters,setFilters]=useState({})
  if(!records.length)return <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
    <ClipboardList className="mx-auto mb-2 text-teal-700"/>
    <p className={heading}>No completed consultations yet</p>
    <p className="mt-1">Visit summaries appear here when the doctor completes a consultation.</p>
  </div>
  const visible=records.filter(record=>matches(record,filters))
  function input(key){
    return {name:key,className:control,value:filters[key]||'',onChange:e=>setFilters({...filters,[key]:e.target.value})}
  }
  return <div className="space-y-4">
    <div className="grid gap-3 text-xs font-semibold sm:grid-cols-2 lg:grid-cols-3">
      <label><Search size={14} className="mr-1 inline"/>Search history
        <input {...input('search')} type="search" placeholder="Doctor, diagnosis or hospital"/></label>
      {Object.entries({hospital:'Hospital',doctor:'Doctor',specialization:'Specialization'}).map(([key,title])=>
        <label key={key} className="min-w-0">{title}
          <select {...input(key)}><option value="">All</option>
            {[...new Set(records.map(r=>r[key]).filter(Boolean))].sort().map(name=><option key={name}>{name}</option>)}
          </select></label>)}
      <label>From date<input type="date" {...input('from')}/></label>
      <label>To date<input type="date" min={filters.from} {...input('to')}/></label>
    </div>
    <div className="flex items-center justify-between text-sm">
      <span role="status">{visible.length} of {records.length} visits · Latest first</span>
      <button className="p-2 font-bold text-teal-800" onClick={()=>setFilters({})}>Clear filters</button>
    </div>
    {!visible.length&&<p className="rounded-xl bg-slate-50 p-5">No consultations match these filters.</p>}
    <ol className="ml-2 space-y-5 border-l-2 border-teal-200 pl-5">
      {visible.map(r=><li key={r.id} className="relative">
        <span className="absolute -left-[31px] top-1 h-5 w-5 rounded-full border-4 border-white bg-teal-600"/>
        <p className="mb-2 font-bold text-teal-800">{date(r.visit_date)} · {time(r.visit_date)}</p>
        <article className="rounded-2xl border border-slate-200 p-4">
          <div className="flex items-start gap-3">
            <Stethoscope className="mt-1 shrink-0 text-[#1685D4]" size={21}/>
            <div><h4 className={heading}>{r.doctor}</h4>
              <p>{r.specialization} · {r.hospital}</p></div>
          </div>
          <p className="mt-3 font-semibold">{r.diagnosis}</p>
          {r.amendments?.map((m,i)=><div key={i} className="mt-3 space-y-1 rounded-xl bg-amber-50 p-3 text-amber-950">
            <h5 className="font-bold">Correction · {m.author} · {date(m.created)} · {time(m.created)}</h5>
            <p>{m.correction}</p><p className="text-xs">Reason · {m.reason}</p>
          </div>)}
          <details className="mt-3 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer font-bold text-teal-800">Consultation summary</summary>
            <Summary note={{...r.details,...r.measurements,...r}}/>
            {r.details?.interpretation && <p>Clinical interpretation · {r.details.interpretation}</p>}
            {r.prescriptions?.map(rx=><details key={rx.id} className="mt-4">
              <summary className="cursor-pointer font-bold text-[#123B70]">
                Prescription · Version {rx.version} · {rx.status}
              </summary>
              <PrescriptionView rx={rx} visit={rx.document.visit} plan={rx.document.plan}/>
            </details>)}
          </details>
        </article>
      </li>)}
    </ol>
  </div>
}

function Consent({visit,reload}) {
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const status=sharingLabel(visit)
  const granted=status==='GRANTED'
  useEffect(()=>{
    if(!granted)return
    const timer=setTimeout(reload,Math.max(100,Date.parse(visit.expires_at)-Date.now()+100))
    return ()=>clearTimeout(timer)
  },[granted,reload,visit.expires_at])
  async function decide(grant){
    if(!window.confirm(grant?'Share previous visit summaries across hospitals with this doctor for up to one hour?':'Withdraw access for this visit?'))return
    setBusy(true);setError('')
    try{
      await apiRequest(visitPath+visit.id+'/consent?grant='+grant,{method:'POST'})
      reload()
    }catch{setError('Unable to update sharing. Refresh and try again.')}finally{setBusy(false)}
  }
  return <section className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-4">
    <h3 className={heading}><LockKeyhole size={19} className="mr-2 inline"/>{status==='REQUESTED'?'History access requested':'History sharing'}</h3>
    <p className="font-bold">{visit.doctor} · {visit.hospital} · {date(visit.appointment_date)}</p>
    <p>Share previous patient-facing summaries and prescriptions from all hospitals for this consultation only. Access ends after one hour, when the consultation closes or when you revoke it.</p>
    <p role="status" className="font-semibold">{granted?'Access granted until '+time(visit.expires_at):status==='REVOKED'?'Access withdrawn':status==='EXPIRED'?'Access expired':'History is private'}</p>
    <div className="flex flex-wrap gap-2">
      {!granted&&<button className={primary} disabled={busy} onClick={()=>decide(true)}>Grant access</button>}
      {(granted||status==='REQUESTED')&&<button disabled={busy} className={secondary} onClick={()=>decide(false)}>{granted?'Revoke access':'Decline'}</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </section>
}

export default function MedicalHistory({history}) {
  const {value:data,error,refresh:reload}=history
  return <section id="medical-history" className={panel+' mt-8 scroll-mt-20 space-y-5 wrap-anywhere text-slate-700'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="rounded-xl bg-teal-50 p-3 text-teal-700"><FileHeart/></span>
        <div><h2 className="text-xl font-extrabold text-[#123B70]">Medical History</h2>
          <p className="text-xs text-slate-500">MADEASI Health ID · {data?.profile.madeasi_health_id}</p></div>
      </div>
      <button className={secondary} onClick={reload}>Refresh history</button>
    </div>
    {error?<p role="alert">{error}</p>:!data?<p role="status">Loading medical history…</p>:<>
      {data.access.map(v=><Consent key={v.id} visit={v} reload={reload}/>)}
      <SelfReported profile={data.profile}/>
      <Link className="inline-block font-bold text-teal-800" to="/profile">Manage medical profile →</Link>
      <h3 className={heading}>Doctor-recorded consultations</h3>
      <Timeline records={data.records}/>
    </>}
  </section>
}
