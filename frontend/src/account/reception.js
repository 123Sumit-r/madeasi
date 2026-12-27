export const RELATIONSHIPS = ['Mother', 'Father', 'Spouse', 'Son', 'Daughter', 'Brother', 'Sister', 'Other']
const TARGET_KEY = 'madeasi_family_member_id'
const FOLLOWUP_KEY = 'madeasi_followup_target'

export function setFollowUpTarget(target) {
  try {
    if (target) sessionStorage.setItem(FOLLOWUP_KEY, JSON.stringify(target))
  } catch { /* ignore */ }
}

export function peekFollowUpTarget() {
  try {
    const raw = sessionStorage.getItem(FOLLOWUP_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearFollowUpTarget() {
  try {
    sessionStorage.removeItem(FOLLOWUP_KEY)
  } catch { /* ignore */ }
}

export function setBookingFamilyTarget(patientId) {
  try {
    if (patientId) sessionStorage.setItem(TARGET_KEY, String(patientId))
  } catch { /* ignore storage restrictions */ }
}

export function peekBookingFamilyTarget() {
  try {
    return sessionStorage.getItem(TARGET_KEY) || ''
  } catch {
    return ''
  }
}

export function clearBookingFamilyTarget() {
  try {
    sessionStorage.removeItem(TARGET_KEY)
  } catch { /* ignore */ }
}

export function identity(form) {
  return { name:form.get('patientName').trim(), dob:form.get('dob'), gender:form.get('gender') }
}

export function matchingMembers(members, person) {
  return members.filter(m => m.dob === person.dob && m.name.trim().toLowerCase() === person.name.trim().toLowerCase())
}

export function familyDetails(form, members) {
  const choice=form.get('member')
  if(choice!=='new') {
    const found=members.find(m=>String(m.id)===choice)
    if(!found) throw Error('Choose an authorized family member.')
    return {patientId:found.id,healthId:found.healthId}
  }
  const patient=identity(form)
  const matches=matchingMembers(members,patient)
  if(matches.length && !form.has('distinct')) throw Error('Review the matching profiles first.')
  return {patient,relationship:form.get('relationship'),contact:form.get('contact'),distinctFrom:matches.map(m=>m.id)}
}

export const pendingArrival = visit => !visit.checked_in_at && ['BOOKED','WAITING','CONFIRMED'].includes(visit.status)

export function canCallNext(doctor, visits) {
  return Boolean(doctor && !doctor.paused &&
    visits.some(v=>v.status==='WAITING' && v.checked_in_at && v.queue_token && v.queue?.eligible!==false) &&
    !visits.some(v=>['CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED'].includes(v.status)))
}
