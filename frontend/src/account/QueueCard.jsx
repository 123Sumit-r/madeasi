import { useEffect, useRef, useState } from 'react'
import { Timer, WifiOff, Check, Info, AlertTriangle, Clock3, Users, Stethoscope, CircleCheck, BellRing } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { clockLabel, visitLabel } from './patientDashboard'
import { servingMessage, patientsAhead, waitLabel, waitRange, consultationPhase, queueAdvice,
  lostMessage, instruction, remainingSeconds,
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
  const [tick,setTick]=useState(()=>performance.now())
  useEffect(()=>{
    const timer=setInterval(()=>setTick(performance.now()),1000)
    return ()=>clearInterval(timer)
  },[])
  const seconds=remainingSeconds(view,tick-receivedAt)
  if (!seconds) return null
  return <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-slate-600">
    <span>Approximate time remaining</span>
    <strong role="timer" aria-label="Hours, minutes and seconds" className="tabular-nums text-[#123B70]">
      {durationLabel(seconds)}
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

const titles={
  SCHEDULED:'Appointment confirmed', VIRTUAL_WAITING:'Check in at reception',
  WAITING:'Checked in', CALLED:'Your turn', IN_CONSULTATION:'Seeing the doctor',
  SKIPPED:'Contact reception', COMPLETED:'Visit complete', EMERGENCY_LEAVE:'Doctor unavailable',
}

function ServingStatus({view,phase}) {
  const previous=useRef(phase)
  const [started,setStarted]=useState(false)
  useEffect(()=>{
    const justStarted=['first','before'].includes(previous.current) && phase==='active'
    previous.current=phase
    if (!justStarted) return
    setStarted(true)
    const timer=setTimeout(()=>setStarted(false),15000)
    return ()=>{clearTimeout(timer);setStarted(false)}
  },[phase])
  return <div role="status" className="flex items-start gap-2 font-bold">
    <Stethoscope aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-teal-700"/>
    <div>
      {started && phase==='active' && <p className="text-teal-800">The doctor has started seeing patients.</p>}
      <p>{servingMessage(view)}{phase==='active' && view.serving &&
        <> <span className="whitespace-nowrap">{view.serving}</span></>}</p>
    </div>
  </div>
}

export default function QueueCard({ view, visit, today, serverTime, arrivalBuffer, refresh, receivedAt, status }) {
  const [due,setDue]=useState(null)
  const scheduled=view.state==='SCHEDULED'
  const remote=view.state==='VIRTUAL_WAITING'
  const waiting=remote || view.state==='WAITING'
  const editable=scheduled || remote
  const lag=Date.parse(serverTime)-Date.parse(view.updated)
  const ageAtReceipt=Math.max(0,lag)
  const online=status==='Live Updates Connected'
  const fallback=status==='Updating Through Fallback'
  const fresh=online || fallback
  const updated=Number.isFinite(Date.parse(view.updated)) && new Date(view.updated).toLocaleTimeString('en-IN',{
    hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Kolkata',
  })
  const phase=consultationPhase(view)
  const range=fresh && waitRange(view)
  // A newly supplied 0–N range is valid. Never turn it into a zero countdown.
  const seconds=range && view.waitMin>0 && view.estimated ? remainingSeconds(view,ageAtReceipt) : null
  useEffect(()=>{
    if (!seconds) return
    const timer=setTimeout(()=>setDue(receivedAt),Math.max(0,seconds*1000-(performance.now()-receivedAt)))
    return ()=>clearTimeout(timer)
  },[receivedAt,seconds])
  const updating=seconds===0 || due===receivedAt
  const showForecast=fresh && waiting && !updating && !['paused','closed','unavailable'].includes(phase)
  const ahead=fresh && waiting && !['closed','unavailable'].includes(phase) && patientsAhead(view.ahead)
  const advice=fresh && waiting && !updating && queueAdvice(view)
  const StatusIcon=!fresh ? WifiOff : view.state==='CALLED' ? BellRing :
    view.state==='WAITING' ? CircleCheck : view.state==='IN_CONSULTATION' ? Stethoscope : Timer
  function time(value) {
    const date=value.slice(0,10)
    return date===visit.appointmentDate ? clockLabel(value.slice(11)) : visitLabel(date,value.slice(11),today)
  }
  const times=[['Scheduled appointment',visitLabel(visit.appointmentDate,visit.slotTime,today)]]
  if (showForecast && view.estimated && range) times.push(['Estimated consultation',time(view.estimated)])
  if (showForecast && remote && view.arriveBy) {
    times.push(['Recommended arrival',time(view.arriveBy)])
    if (view.leaveBy) times.push(['Recommended departure',time(view.leaveBy)])
    else if (view.travel==null) times.push(['Recommended departure','Add travel time'])
  }
  return <section aria-label={scheduled?'Scheduled queue':'Live queue'} className="@container my-3 overflow-hidden rounded-2xl border border-sky-200 bg-white">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 bg-[#123B70] px-4 py-2 text-white">
      <strong className="flex items-center gap-2 text-base"><StatusIcon aria-hidden="true" size={18}/>
        {!fresh ? 'Last known appointment' : remote && ['closed','unavailable'].includes(phase)
          ? 'Contact reception' : titles[view.state] || 'Appointment update'}
      </strong>
      {updated && <span className="text-xs font-medium">Last updated {updated} IST</span>}
    </div>
    {!online && <div role="status" className="bg-amber-50 px-4 py-2 font-medium text-amber-950">
      {fallback ? 'Live updates are temporarily unavailable. This page checks for changes every 20 seconds.' : lostMessage}
      <button type="button" className="ml-2 min-h-11 font-bold underline" onClick={refresh}>Refresh queue</button>
    </div>}
    <div role="status" className="flex items-start gap-2 bg-sky-50 px-4 py-3 text-[#123B70]">
      <Info aria-hidden="true" className="mt-0.5 shrink-0" size={18}/>
      <div className="space-y-1">
        <p className="font-semibold">{fresh ? instruction(view) : 'Check with reception for the latest information.'}</p>
        {fresh && scheduled && <p>On the day, visit reception to verify your appointment and check in.</p>}
        {advice && <p>{advice}</p>}
        {showForecast && view.guidance==='ARRIVAL' && view.leaveBy && view.leaveBy<=view.updated.slice(0,19) &&
          <p>It’s time to leave. Contact reception if you may be late.</p>}
      </div>
    </div>
    {showForecast && view.delayed && view.estimated && <p className="flex gap-2 bg-orange-50 px-4 py-2 font-medium text-orange-950">
      <AlertTriangle aria-hidden="true" className="shrink-0" size={18}/>Your doctor is running behind schedule. Your estimated time may change.
    </p>}
    {fresh && <Progress state={view.state}/>}
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[#123B70]">
      <div><p className="text-xs font-medium text-slate-600">Your token</p>
        <strong className="text-2xl tabular-nums">{visit.queueToken}</strong>
      </div>
      {fresh && (waiting || scheduled) && <div className="min-w-0 flex-1 basis-52 space-y-1.5">
        <ServingStatus view={view} phase={phase}/>
        {ahead && <p className="flex items-start gap-2"><Users aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-teal-700"/>{ahead}</p>}
      </div>}
    </div>
    {fresh && (waiting || scheduled) && <div className="space-y-1 border-t border-sky-100 bg-sky-50 px-4 py-3 text-[#123B70]">
      <h4 className="flex items-center gap-2 font-bold" aria-label={range && !updating ? 'Estimated waiting time: '+range : undefined}>
        <Clock3 aria-hidden="true" size={16}/>Estimated waiting time
      </h4>
      <p className="font-medium">{waitLabel(view,updating)}</p>
      {range && !updating && <p className="text-xs text-slate-600">Waiting times are approximate and may change as consultations progress.</p>}
      {online && seconds>0 && !updating && <Countdown key={receivedAt} view={view} receivedAt={receivedAt-ageAtReceipt}/>}
    </div>}
    <div className="space-y-2 bg-teal-50 px-4 pt-3 text-teal-950">
      <dl className="space-y-1">
        {times.map(([title,value])=><div key={title} className="flex flex-wrap justify-between gap-x-2">
          <dt>{title}</dt><dd className="font-bold tabular-nums">{value}</dd>
        </div>)}
      </dl>
      {editable ? <TravelEditor visit={visit} travel={view.travel} refresh={refresh}/> :
        <p className="pb-3">Travel time · {view.travel==null?'Not set':view.travel+' min'}</p>}
    </div>
    {editable && fresh && <p className="px-4 py-2 text-slate-700">
      <strong>Hospital arrival guidance · </strong>
      {arrivalBuffer==null?'Follow your booking instructions.':
        arrivalBuffer===0?'Arrive at the estimated consultation time.':
        'Plan to arrive '+arrivalBuffer+' min before your estimated consultation.'}
      {view.reportBy && <strong> Report by {time(view.reportBy)} IST at the latest.</strong>}
    </p>}
  </section>
}
