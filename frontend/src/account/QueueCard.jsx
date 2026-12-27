import { useEffect, useState, useSyncExternalStore } from 'react'
import { Timer, Radio, WifiOff, Check, Info, AlertTriangle, Clock3 } from 'lucide-react'
import { connectionSnapshot, observeLive } from '../services/live'
import { apiRequest } from '../services/apiClient'
import { clinicTime, queueLabel, waitLabel, connectionLabel, instruction, remainingSeconds,
  durationLabel, stageIndex, parseTravel } from './queue'
import { control, primary, secondary } from './doctor'

function Progress({ state }) {
  const index=stageIndex(state)
  if(index<0) return null
  return <ol aria-label="Visit progress" className="flex px-1 pt-3 pb-2 text-xs font-semibold">
    {['Booked','Queue','Check-in','Visit','Done'].map((stage,i)=>
      <li key={stage} aria-current={i===index?'step':undefined}
        className={'relative flex flex-1 flex-col items-center gap-1 '+(i<=index?'text-teal-800':'text-slate-500')}>
        {i>0 && <span aria-hidden="true" className={'absolute right-1/2 top-2.5 h-0.5 w-full '+(i<=index?'bg-teal-600':'bg-slate-200')}/>}
        <span aria-hidden="true" className={'z-10 grid size-5 place-items-center rounded-full ring-2 ring-white '+
          (i===index?'bg-[#123B70] text-white':i<index?'bg-teal-700 text-white':'bg-slate-100')}>
          {i<index?<Check size={14}/>:i+1}
        </span>{stage}
      </li>)}
  </ol>
}

function Countdown({view,receivedAt}) {
  const [tick,setTick]=useState(receivedAt)
  const seconds=remainingSeconds(view,tick-receivedAt)
  const running=seconds>0
  useEffect(()=>{
    if(!running) return
    const timer=setInterval(()=>setTick(performance.now()),1000)
    return ()=>clearInterval(timer)
  },[running])
  if(seconds==null) return null
  return <div className="flex flex-wrap items-center justify-between gap-1 border-t border-sky-100 bg-sky-50 px-4 py-2 text-sm text-[#123B70]">
    <span className="flex items-center gap-1.5 font-semibold"><Clock3 size={16}/>Estimated time until your turn</span>
    <strong role="timer" aria-label="Hours, minutes and seconds" className="text-lg tabular-nums">
      {seconds===0?'Estimate due · Awaiting update':durationLabel(seconds)}
    </strong>
  </div>
}

function TravelEditor({visit,travel,refresh}) {
  const [feedback,setFeedback]=useState('')
  const [saving,setSaving]=useState(false)
  const [draft,setDraft]=useState(null)
  const value=draft??String(travel??'')
  function choose(minutes) {
    setDraft(String(minutes))
    setFeedback('')
  }
  async function save(event) {
    event.preventDefault()
    if(saving) return
    setSaving(true)
    setFeedback('')
    try {
      await apiRequest('/v1/patients/me/queue/'+visit.id+'/travel',{method:'PUT',body:{minutes:parseTravel(value)}})
      setFeedback(value===''?'Travel time cleared':'Travel time saved')
      setDraft(null)
      refresh()
    } catch(error) { setFeedback(error.message) }
    finally { setSaving(false) }
  }
  return <details className="border-t border-teal-200">
    <summary className="min-h-11 cursor-pointer py-3 font-bold">Travel time · {travel==null?'Add minutes':travel+' min'}</summary>
    <form onSubmit={save} className="space-y-2 pb-3">
      <p className="text-sm">Enter your own travel estimate. Traffic can change your journey time.</p>
      <div className="flex flex-wrap gap-1.5">{[15,30,45,60].map(minutes=>
        <button key={minutes} type="button" disabled={saving} aria-pressed={value===String(minutes)}
          className={secondary+' min-h-11 grow px-2 aria-pressed:bg-[#123B70] aria-pressed:text-white'}
          onClick={()=>choose(minutes)}>{minutes} min</button>)}</div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-32 flex-1">Custom duration
          <input type="number" inputMode="numeric" aria-label="Journey in minutes" className={control+' min-h-11'}
            name="travel" min="0" max="1440" step="1" value={value} onChange={e=>choose(e.target.value)} disabled={saving}/>
        </label>
        <button className={primary+' min-h-11'} disabled={saving}>{saving?'Saving…':'Save'}</button>
      </div>
      <p className="text-sm">Use whole minutes up to 1,440. Leave blank and save to clear.</p>
      <p role="status" className="font-semibold">{feedback}</p>
    </form>
  </details>
}

export default function QueueCard({ view, visit, arrivalBuffer, refresh, stale, receivedAt, connection }) {
  const current=useSyncExternalStore(observeLive,connectionSnapshot)
  const label=connectionLabel(current,connection,stale)
  const online=label==='Live Updates Connected'
  const fallback=label==='Updating Through Fallback'
  const updated=new Date(view.updated).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Kolkata'})
  const scheduled=view.state==='SCHEDULED'
  const waiting=['VIRTUAL_WAITING','WAITING'].includes(view.state)
  const editable=scheduled || view.state==='VIRTUAL_WAITING'
  const pending=scheduled || waiting?'Pending':'—'
  const metrics=[
    ['Your token',visit.queueToken],
    ['Currently serving',scheduled?'Not Started':view.serving || (view.availability==='Before clinic hours'?'Not Started':'Idle')],
    ['Estimated patients ahead',view.ahead??pending],
    ['Estimated wait',waiting || scheduled || view.state==='SKIPPED'?waitLabel(view):'—'],
  ]
  function estimate(value, fallback=pending) {
    if(!waiting || !value) return fallback
    const date=value.slice(0,10)
    return (date===visit.appointmentDate?'':date+' ')+clinicTime(value)+' IST'
  }
  const times=[
    ['Scheduled appointment',visit.appointmentDate+(visit.slotTime?' · '+visit.slotTime.slice(0,5)+' IST':'')],
    ['Estimated consultation',estimate(view.estimated)],
    ['Recommended arrival',estimate(view.arriveBy,view.state==='WAITING'?'Checked in':pending)],
    ['Recommended departure',estimate(view.leaveBy,view.arriveBy && view.travel==null?'Add travel time':pending)],
  ]
  const fresh=online || fallback
  return <section aria-label={scheduled?'Scheduled queue':'Live queue'} className="@container my-3 overflow-hidden rounded-2xl border border-sky-200 bg-white">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 bg-[#123B70] px-4 py-2 text-white">
      <strong className="flex items-center gap-2 text-base"><Timer size={18}/>{queueLabel(view.state)}</strong>
      <span className="flex flex-wrap items-center gap-1 text-xs font-medium">
        {online?<Radio size={15}/>:<WifiOff size={15}/>}{label} · Updated {updated} IST
      </span>
    </div>
    {!online && <p role="status" className="bg-amber-50 px-4 py-2 font-medium text-amber-950">
      {fallback?'Live connection lost. Checking periodically.':'Reconnecting to live updates.'} Information may be outdated.
    </p>}
    <div role="status" className="flex items-start gap-2 bg-sky-50 px-4 py-3 text-[#123B70]">
      <Info className="mt-0.5 shrink-0" size={18}/>
      <div>
        <p className="font-semibold">{fresh || scheduled?instruction(view):'Check with reception before relying on the last estimate.'}</p>
        {fresh && view.guidance==='VIRTUAL_WAITING' && view.approachAlerts && <p>Keep this page open for in-app alerts.</p>}
        {fresh && view.guidance==='ARRIVAL' && view.leaveBy && view.leaveBy<=view.updated.slice(0,19) &&
          <p>Departure time reached. Contact reception if you may be late.</p>}
      </div>
    </div>
    {view.delayed && waiting && view.estimated && <p className="flex gap-2 bg-orange-50 px-4 py-2 font-medium text-orange-950">
      <AlertTriangle className="shrink-0" size={18}/>Your doctor is running behind schedule. Your estimated consultation time has been updated.
    </p>}
    <Progress state={view.state}/>
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 px-4 pb-3 pt-1 @min-[46rem]:grid-cols-4">
      {metrics.map(([title,value],i)=><div key={title}>
        <dt className="text-slate-600">{title}</dt>
        <dd className={'font-bold tabular-nums text-[#123B70] '+(i===0?'text-3xl':String(value).length>16?'text-sm':'text-xl')}>{value}</dd>
      </div>)}
    </dl>
    {fresh && waiting && view.estimateInstant && <Countdown key={receivedAt} view={view} receivedAt={receivedAt}/>}
    <div className="space-y-2 bg-teal-50 px-4 pt-3 text-teal-950">
      <div className="flex flex-wrap justify-between gap-1 font-bold text-teal-800">
        <span>{view.arrival}</span>{view.availability && view.availability!=='Open' && <span>{view.availability}</span>}
      </div>
      <dl className="space-y-1">
        {times.map(([title,value])=><div key={title} className="flex flex-wrap justify-between gap-x-2">
          <dt>{title}</dt><dd className="font-bold tabular-nums">{value}</dd>
        </div>)}
      </dl>
      {scheduled && <p>Live queue estimates will become available on your appointment day.</p>}
      {waiting && view.estimated && <p>Estimates can change. Follow hospital reporting instructions.</p>}
      {editable ? <TravelEditor visit={visit} travel={view.travel} refresh={refresh}/> :
        <p className="pb-3">Travel time · {view.travel==null?'Not set':view.travel+' min'}</p>}
    </div>
    {editable && <p className="px-4 py-2 text-slate-700">
      <strong>Hospital arrival guidance · </strong>
      {arrivalBuffer==null?'Follow your booking instructions.':
        arrivalBuffer===0?'Arrive at the estimated consultation time.':
        'Plan to arrive '+arrivalBuffer+' min before your estimated consultation.'}
      {view.reportBy && <strong> Report by {clinicTime(view.reportBy)} IST at the latest.</strong>}
    </p>}
  </section>
}
