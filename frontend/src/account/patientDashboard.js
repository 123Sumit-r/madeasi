import { shift, todayIST } from './doctor.js'
import { queueForVisit } from './queue.js'

const zone = 'Asia/Kolkata'
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit' })
const calendarDate = new Intl.DateTimeFormat('en-GB', {timeZone:zone, day:'numeric', month:'short', year:'numeric'})
const weekday = new Intl.DateTimeFormat('en-GB', {timeZone:zone, weekday:'long'})

export function displayName(name) {
  return name?.trim().replace(/\s+/g, ' ').replace(/(^|[\s-])\p{Ll}/gu, c=>c.toUpperCase()) || 'Patient'
}

export function clinicDay(serverTime) {
  return Number.isFinite(Date.parse(serverTime)) ? dayFormat.format(new Date(serverTime)) : todayIST()
}

// Appointments and estimates use wall time at the clinic, not the browser's zone.
export function clockLabel(time) {
  if (!time) return ''
  const hour=Number(time.slice(0,2))
  return (hour%12 || 12)+time.slice(2,5)+(hour<12?' AM':' PM')
}

export function visitLabel(date, time, today) {
  if (!date) return 'Date unavailable'
  const local=new Date(date+'T00:00:00+05:30')
  const day=date===today ? 'Today' :
    (date===shift(today,1)?'Tomorrow':weekday.format(local))+', '+calendarDate.format(local)
  return day+(time?' · '+clockLabel(time):'')
}

export function needsAttention(visit, view) {
  return ['EMERGENCY_LEAVE','CHECKED_IN','CALLED','IN_CONSULTATION','SKIPPED'].includes(visit.status)
    || !!visit.checkedInAt || ['WAITING','SKIPPED','CALLED','IN_CONSULTATION'].includes(view?.state)
    || !!(view?.approaching || view?.expectedSoon || view?.delayed)
    || ['PREPARE','ARRIVAL','RECEPTION'].includes(view?.guidance)
}

function rank(visit, view) {
  if (visit.status==='CALLED' || view?.state==='CALLED') return 0
  if (visit.checkedInAt || ['CHECKED_IN','IN_CONSULTATION'].includes(visit.status) ||
      ['WAITING','IN_CONSULTATION'].includes(view?.state)) return 1
  return needsAttention(visit,view) ? 2 : 3
}

export function groupVisits(snapshot, today) {
  const sameDay=[], future=[], history=[], unresolved=[]
  const priorities=new Map()
  for(const a of snapshot?.upcoming || []) {
    if (['COMPLETED','CONSULTATION_COMPLETED','VISIT_COMPLETED','CANCELLED','NO_SHOW'].includes(a.status)) {
      history.push(a)
    } else if (a.appointmentDate>today) future.push(a)
    else if (a.appointmentDate===today) {
      sameDay.push(a)
      priorities.set(a.id,rank(a,queueForVisit(snapshot,a)))
    } else if (a.status==='EMERGENCY_LEAVE') unresolved.push(a)
    else history.push(a)
  }
  const chronological=(a,b)=>a.appointmentDate.localeCompare(b.appointmentDate) ||
    (a.slotTime || '24:00').localeCompare(b.slotTime || '24:00') || a.id-b.id
  sameDay.sort((a,b)=>priorities.get(a.id)-priorities.get(b.id) || chronological(a,b))
  future.sort(chronological)
  return {sameDay,future,history,unresolved}
}

export function hospitalFilters(input, hospitals) {
  const term=input.trim()
  if (!term) return {}
  const match=term.toLowerCase()
  const includes=s=>s?.toLowerCase().includes(match)
  const exact=s=>s?.toLowerCase()===match
  const location=hospitals.some(h=>[h.city,h.locality,h.pin,h.address].some(includes))
  const name=hospitals.some(h=>exact(h.name))
  return term.length<=150 && location && (!name || hospitals.some(h=>exact(h.city)))
    ? {location:term} : {q:term}
}
