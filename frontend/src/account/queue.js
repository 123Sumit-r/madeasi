// Server returns local clinic timestamps for the estimated schedule and an offset for the snapshot.
export const clinicTime = value => value?.slice(11,16) || '—'

// Only the server determines a visit's state. These labels describe its next step.
const directions = {
  SCHEDULED: 'Your appointment is confirmed. Live tracking will become available on your appointment day.',
  VIRTUAL_WAITING: 'You can continue waiting at home. We will notify you when your consultation is approaching.',
  PREPARE: 'Your consultation is approaching. Please prepare to leave for the hospital.',
  ARRIVAL: 'Please reach the hospital by your recommended arrival time.',
  RECEPTION: 'Please visit the reception desk for appointment verification and check-in.',
  WAITING: 'You have successfully checked in. Please wait for your turn.',
  CALLED: 'Your turn has arrived. Please proceed to the consultation room.',
  IN_CONSULTATION: 'Your consultation is in progress.',
  SKIPPED: 'Your turn has been temporarily skipped. Please contact reception.',
  COMPLETED: 'Your consultation has been completed. Your available health records can be accessed from My Health Records.',
  UNAVAILABLE: 'Timing is unavailable. Check with reception before travelling.',
  EMERGENCY_LEAVE: 'Your doctor is unavailable. Review your appointment before travelling.',
}

export function instruction(view) {
  if (view.availability==='Queue paused' && ['WAITING','VIRTUAL_WAITING'].includes(view.state))
    return 'The queue is paused. Check with reception about your reporting time.'
  const key=view.guidance || view.state
  if (key==='VIRTUAL_WAITING' && !view.approachAlerts)
    return 'You can follow your queue from home. Check your appointment and hospital reporting time before travelling.'
  return directions[key] || directions.UNAVAILABLE
}

export const stageIndex = state => ({
  SCHEDULED:0, VIRTUAL_WAITING:1, SKIPPED:1, WAITING:2, CALLED:3, IN_CONSULTATION:3, COMPLETED:4,
}[state] ?? -1)

export function remainingSeconds(view, elapsed) {
  if (!['WAITING','VIRTUAL_WAITING'].includes(view.state) || view.availability==='Queue paused') return null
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

export function waitLabel(view) {
  if (view.state==='SCHEDULED') return 'Available on appointment day'
  if (view.state==='SKIPPED') return 'Check with reception'
  if (view.availability==='Queue paused') return 'Paused'
  if (view.waitMin==null || view.waitMax==null) return 'Unavailable'
  return view.waitMin+'–'+view.waitMax+' min'
}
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
