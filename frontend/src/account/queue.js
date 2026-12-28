// Server returns local clinic timestamps for the estimated schedule and an offset for the snapshot.
export const clinicTime = value => value?.slice(11,16) || '—'

// Only the server determines a visit's state. These labels describe its next step.
const directions = {
  SCHEDULED: 'Your appointment is confirmed. Check this page on your appointment day for live updates.',
  VIRTUAL_WAITING: 'Your queue is active. Keep checking your estimated waiting time.',
  PREPARE: 'Your turn may be approaching. Please remain available and follow hospital instructions.',
  ARRIVAL: 'Please reach the hospital by your recommended arrival time.',
  RECEPTION: 'Please visit the reception desk to verify your appointment and check in.',
  WAITING: 'Your arrival has been confirmed. You are now in the hospital queue.',
  CALLED: 'Your turn has arrived. Please proceed to the consultation room.',
  IN_CONSULTATION: 'Your consultation is currently in progress.',
  SKIPPED: 'Your turn has been temporarily skipped. Please contact reception.',
  COMPLETED: 'Your consultation has been completed.',
  UNAVAILABLE: 'Check with reception before travelling.',
  EMERGENCY_LEAVE: 'Your doctor is unavailable. Review your appointment before travelling.',
}

export function consultationPhase(view) {
  if (view.state==='SCHEDULED') return 'scheduled'
  switch (view.availability) {
    case 'Queue paused':
    case 'Doctor on break': return 'paused'
    case 'Doctor unavailable': return 'unavailable'
    case 'Before clinic hours': return 'before'
    case 'Clinic closed': if (!view.serving) return 'closed'
  }
  if (view.serving || view.consultationsStarted) return 'active'
  // Older responses cannot distinguish a first call from a gap between patients.
  return view.consultationsStarted===false ? 'first' : 'unknown'
}

export function servingMessage(view) {
  switch (consultationPhase(view)) {
    case 'scheduled': return 'Your queue will open on your appointment day.'
    case 'before': return 'Your consultation queue will start soon.'
    case 'first': return "Doctor hasn't started consultations yet."
    case 'paused': return 'Consultations are temporarily paused. Your estimated waiting time may change.'
    case 'closed': return view.consultationsStarted ? "Today's consultations are completed." : 'The clinic is closed.'
    case 'unavailable': return 'The doctor is currently unavailable.'
    case 'active': return view.serving ? 'Doctor is attending token' : 'The doctor is between consultations.'
    default: return 'Waiting for queue information'
  }
}

export function instruction(view) {
  if (view.state==='VIRTUAL_WAITING' && ['closed','unavailable'].includes(consultationPhase(view)))
    return 'Please check with reception about your appointment.'
  if (view.state==='VIRTUAL_WAITING') return view.arrival==='Checked in'
    ? 'Please ask reception to confirm your check-in.' : directions.RECEPTION
  return directions[view.state] || directions.UNAVAILABLE
}

export function queueAdvice(view) {
  const phase=consultationPhase(view)
  if (phase==='first') return "Your appointment is confirmed. We'll notify you when the doctor starts seeing patients. Keep this page open for updates."
  if (phase==='closed' || phase==='unavailable') return view.state==='WAITING' ? 'Please check with reception about your appointment.' : null
  if (phase!=='active' || view.guidance==='RECEPTION') return null
  if (view.state==='VIRTUAL_WAITING' && view.guidance==='ARRIVAL') return directions.ARRIVAL
  if (view.guidance==='PREPARE' || view.approaching) return directions.PREPARE
  if (view.guidance==='UNAVAILABLE' && view.state==='VIRTUAL_WAITING') return directions.UNAVAILABLE
  return waitRange(view) ? directions.VIRTUAL_WAITING : null
}

export function patientsAhead(ahead) {
  if (!Number.isInteger(ahead) || ahead<0) return null
  return ahead===0 ? 'No patients are currently ahead of you. Please wait for your consultation call.'
    : 'Patients waiting before you: '+ahead
}

export function waitRange(view) {
  const {waitMin,waitMax}=view
  if (!['WAITING','VIRTUAL_WAITING'].includes(view.state) ||
      !['active','unknown'].includes(consultationPhase(view)) ||
      !Number.isInteger(waitMin) || !Number.isInteger(waitMax) ||
      waitMin<0 || waitMax<waitMin || waitMax===0) return null
  return waitMin+'–'+waitMax+' minutes'
}

export function waitLabel(view, expired=false) {
  const phase=consultationPhase(view)
  if (phase==='scheduled') return 'Waiting for queue information'
  if (phase==='first' || phase==='before') return 'Your waiting time will be available once consultations begin.'
  if (expired) return "We're updating your estimated waiting time."
  const range=waitRange(view)
  if (range) return 'Your turn is expected in approximately '+range+'.'
  if (phase==='active' && view.estimateInstant) return "We're calculating your expected waiting time."
  return 'Your waiting time is not available yet.'
}

export const stageIndex = state => ({
  SCHEDULED:0, VIRTUAL_WAITING:1, SKIPPED:1, WAITING:2, CALLED:3, IN_CONSULTATION:3, COMPLETED:4,
}[state] ?? -1)

export function remainingSeconds(view, elapsed) {
  if (!waitRange(view) || !view.estimateInstant) return null
  const ms=Date.parse(view.estimateInstant)-Date.parse(view.updated)-Math.max(0,elapsed)
  return Number.isFinite(ms) ? Math.max(0,Math.ceil(ms/1000)) : null
}

export function durationLabel(seconds) {
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
    .map(n=>String(n).padStart(2,'0')).join(' : ')
}

export function connectionLabel(current, received, error) {
  if (error) return 'Connection Lost'
  if (current.phase==='connected') return current.revision===received?.revision?'Live Updates Connected':'Reconnecting'
  if (received && received.phase!=='connected') return 'Updating Through Fallback'
  return current.phase==='reconnecting'?'Reconnecting':'Connection Lost'
}

export const lostMessage="Live updates are temporarily unavailable. We're trying to reconnect. Please refresh if the issue continues."

// The snapshot time and the individual position timestamps come from the clinic.
export function positionLifetime(serverTime, updated) {
  const lag=Date.parse(serverTime)-Date.parse(updated)
  return Number.isFinite(lag) ? Math.max(0,90000-Math.max(0,lag)) : 0
}

export function parseTravel(value) {
  if(value==='') return null
  if(!/^\d+$/.test(value) || Number(value)>1440) throw Error('Enter a whole number from 0 to 1,440 minutes.')
  return Number(value)
}

// Keep event history, but never replay old directions as current instructions.
export function noticeText(n) {
  const historical={
    QUEUE_ARRIVAL:'An arrival or departure reminder was sent.',
    QUEUE_APPROACHING:'Your consultation was approaching.',
    QUEUE_CALLED:'Reception called your token.',
    QUEUE_SKIPPED:'Reception temporarily skipped your token.',
    QUEUE_DELAY:'Your consultation estimate changed.',
  }
  const summary=historical[n.notificationType] ||
    (n.notificationType==='QUEUE_UPDATE' && /departure|arrival|approaching|paused|resumed|running late|check in|Estimated consultation in/i.test(n.messageBody)
      ? 'Your queue information changed.' : null)
  return summary ? summary+' Check My Appointments for the latest status.' : n.messageBody
}

export function noticeKind(n) {
  const type=n.notificationType
  if(['QUEUE_CANCELLED','QUEUE_SKIPPED','QUEUE_NO_SHOW','EMERGENCY_LEAVE'].includes(type)) return 'urgent'
  if(['QUEUE_DELAY','QUEUE_ARRIVAL','QUEUE_CALLED'].includes(type)) return 'action'
  if(type==='QUEUE_APPROACHING') return 'soon'
  if(['QUEUE_CONFIRMED','QUEUE_CHECKED_IN','VISIT_COMPLETED'].includes(type)) return 'success'
  // Older Day 28.1 queue alerts were stored under a single type.
  if(type==='QUEUE_UPDATE') {
    if(/cancelled|skipped|no-show/i.test(n.messageBody)) return 'urgent'
    if(/running late|arrival approaching|departure approaching|changed significantly/i.test(n.messageBody)) return 'action'
    if(/Turn approaching|Estimated consultation in/.test(n.messageBody)) return 'soon'
    if(/^Confirmed/.test(n.messageBody)) return 'success'
  }
  return 'info'
}

// Use the server's clinic clock even if the browser has another time zone or clock skew.
export function clinicRefreshDelay(snapshot) {
  const delay = Date.parse(snapshot.nextClinicDay) - Date.parse(snapshot.serverTime)
  return Number.isFinite(delay) && delay > 0 ? delay + 250 : null
}

export function queueForVisit(snapshot, visit) {
  const current = snapshot?.positions?.find(v => v.appointment === visit.id)
  if (current) return current
  const plan = snapshot?.scheduled?.find(v => v.appointment === visit.id)
  if (!plan || !visit.queueToken || visit.checkedInAt ||
      !['CONFIRMED', 'BOOKED', 'WAITING'].includes(visit.status)) return null
  return {
    appointment: visit.id, state: 'SCHEDULED', travel: plan.travel,
    arrival: 'Not Checked In', updated: snapshot.serverTime,
  }
}

// Reception uses these short operational labels. Patient cards use full instructions.
export const queueLabel = state => ({
  SCHEDULED:'Scheduled',
  VIRTUAL_WAITING:'Virtual waiting', WAITING:'Waiting', SKIPPED:'Temporarily skipped',
  CALLED:'Called', IN_CONSULTATION:'In consultation', COMPLETED:'Completed',
  EMERGENCY_LEAVE:'Emergency leave', NO_SHOW:'No-show', CANCELLED:'Cancelled',
}[state] || state)

export const queueFields=[
  ['defaultMinutes','Default visit duration',5,240],
  ['arrivalBuffer','Arrival buffer',0,360],
  ['checkInGrace','Check-in grace before skip',0,240],
  ['significantDelay','Significant time change',1,720],
  ['reminderLead','Departure and arrival reminder lead',0,120],
]

export function readSettings(data) {
  const optional = key => data.get(key) || null
  return {
    ...Object.fromEntries(queueFields.map(([k])=>[k,optional(k)===null?null:Number(data.get(k))])),
    allowSkip:optional('allowSkip')===null?null:data.get('allowSkip')==='true',
    walkIns:optional('walkIns'),reinsertion:optional('reinsertion'),
    minutes:thresholds(data.get('minutes')||''),ahead:thresholds(data.get('ahead')||''),email:data.has('email'),
  }
}

export function thresholds(text) {
  if(!text.trim()) return null
  const parts=text.split(',').map(value=>value.trim())
  if(parts.length>6 || parts.some(x=>!/^\d+$/.test(x))) throw Error('Enter up to six whole numbers separated by commas.')
  return [...new Set(parts.map(Number))].sort((a,b)=>b-a)
}
