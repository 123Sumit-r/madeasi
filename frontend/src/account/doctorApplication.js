export const documents = {
  registration:'Medical registration certificate', degree:'Medical degree certificate',
  specialty:'Specialization certificate', experience:'Experience certificate',
  support1:'Supporting document 1', support2:'Supporting document 2',
}
export const decisions = {
  PENDING_VERIFICATION:['UNDER_REVIEW'], UNDER_REVIEW:['APPROVED','CHANGES_REQUESTED','REJECTED'],
  APPROVED:['SUSPENDED'], SUSPENDED:['APPROVED'],
}
export const labels = {
  DRAFT:'Draft', PENDING_VERIFICATION:'Verification pending', UNDER_REVIEW:'Under review',
  CHANGES_REQUESTED:'Changes requested', REJECTED:'Rejected', APPROVED:'Approved', SUSPENDED:'Suspended',
  INVITED:'Invited', REQUESTED:'Requested', PENDING_APPROVAL:'Pending approval', ACTIVE:'Active',
  INACTIVE:'Inactive', LEGACY:'Existing listing', SETTINGS:'Settings updated',
}

export function doctorDestination(hasOperationalSite, pathname) {
  if (!hasOperationalSite) return '/doctor/onboarding'
  return pathname === '/profile' ? '/profile' : '/dashboard/doctor'
}

export function resumeStep(item) {
  if (!item.draft) return 'profile'
  if (item.status === 'DRAFT' && (!item.draft.site||item.hospitalUnavailable)) return 'hospital'
  return 'documents'
}
export function eligibleChoices(options,city,query,invitedId) {
  const term=query.trim().toLowerCase()
  return options.filter(h=>(!invitedId||h.id===invitedId)
    && (!city||h.city.trim().toLowerCase()===city.trim().toLowerCase())
    && [h.name,h.city,h.locality,h.state,h.pincode,h.address_line].join(' ').toLowerCase().includes(term))
}
export function siteFrom(form, current) {
  const minutes=Number(form.get('minutes'))
  const start=form.get('start'),end=form.get('end')
  const types=form.getAll('types'), days=form.getAll('day')
  if (!types.length || !days.length) throw Error('Select at least one visit type and one working day.')
  if (start>=end) throw Error('Closing time must follow opening time.')
  return {department:form.get('department'),fee:Number(form.get('fee')),hospitalId:Number(form.get('hospitalId')),
    schedule:{revision:current?.revision??0,types,dates:current?.dates??[],
      week:days.map(day=>({day:Number(day),hours:{start,end,minutes,breaks:[]}}))}}
}
