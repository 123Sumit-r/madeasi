export const groups = ['Recommended Tests', 'Tests in Progress', 'Completed Reports']
export const groupFor = t => t.status === 'REPORT_AVAILABLE' ? 2 : ['RECOMMENDED','CANCELLED'].includes(t.status) ? 0 : 1
export const label = value => value?.replaceAll('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase())
export const stamp = value => value ? new Date(value).toLocaleString('en-IN', {
  timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'short'
}) + ' IST' : 'Pending'
export const day = value => new Date(new Date(value).getTime() + 330*60000).toISOString().slice(0,10)

export function matchesLab(t, filters) {
  const haystack = [t.patient,t.health_id,t.code,t.appointment_id,t.name,t.hospital,t.doctor,t.category].join(' ').toLowerCase()
  return Object.entries(filters).every(([key,value]) => {
    if (!value) return true
    if (key==='search') return haystack.includes(value.trim().toLowerCase())
    if (key==='from') return day(t.ordered_at)>=value
    if (key==='to') return day(t.ordered_at)<=value
    if (key==='availability') return value==='Delayed' ? t.delayed : value==='Released' ? groupFor(t)===2 : groupFor(t)!==2 && t.status!=='CANCELLED'
    return value===t[key]
  })
}

export function labOrder(form, tests, review) {
  if (!tests.length && !review) return null
  const required = review ? form.getAll('requiredReport').map(Number) : []
  if (review && !required.length) throw Error('Select the reports required for follow-up.')
  return {tests, required, priority:form.get('priority'), reason:form.get('clinicalReason'),
    instructions:form.get('preparation'), reviewReason:form.get('reviewReason'),
    reviewInstructions:form.get('reviewInstructions'), deadline:form.get('deadline') || null,
    intervalDays:Number(form.get('intervalDays')) || null}
}

export const labStats = tests => {
  const count = fn => tests.filter(fn).length
  const at = status => count(t => t.status===status)
  return [
    ['New test requests',new Set(tests.filter(t=>t.status==='RECOMMENDED').map(t=>t.code)).size],
    ['Registered tests',at('REGISTERED')],
    ['Sample collection pending',count(t=>t.status==='REGISTERED' && t.sample)],
    ['Tests in progress',at('IN_PROGRESS')+at('SAMPLE_COLLECTED')],
    ['Awaiting verification',count(t=>['SUBMITTED','VERIFIED'].includes(t.state))],
    ['Released reports',at('REPORT_AVAILABLE')],
    ['Delayed reports',count(t=>t.delayed)],
    ['Urgent requests',new Set(tests.filter(t=>t.priority==='URGENT' && !['REPORT_AVAILABLE','CANCELLED'].includes(t.status)).map(t=>t.code)).size]
  ]
}
