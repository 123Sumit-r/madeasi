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
    visits.some(v=>v.status==='WAITING' && v.checked_in_at && v.queue_token) &&
    !visits.some(v=>['CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED'].includes(v.status)))
}
