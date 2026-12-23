export const visitPath = '/v1/consultations/'
export const noteFields = {
  complaint: 'Chief complaint', symptoms: 'Reported symptoms', observations: 'Clinical observations',
  assessment: 'Clinical assessment', diagnosis: 'Diagnosis', treatment: 'Treatment summary',
  advice: 'General advice', followUp: 'Follow-up recommendations', patientNotes: 'Notes for the patient',
}
export const needed = ['complaint','diagnosis','treatment']
export const measurements = {
  systolic: ['Systolic','mmHg',1,400,1], diastolic: ['Diastolic','mmHg',1,400,1],
  temperature: ['Temperature','°C',10,60,0.1], pulse: ['Pulse','bpm',1,500,1], weight: ['Weight','kg',0.01,1000,0.01],
}
export function buildNote(form) {
  const note = {}
  for (const key of [...Object.keys(noteFields),'privateNotes','followUpDate'])
    note[key]=form.get(key)?.trim() || null
  for (const key of Object.keys(measurements)) note[key]=form.get(key) ? Number(form.get(key)) : null
  if ((note.systolic==null)!==(note.diastolic==null) || (note.systolic!=null && note.systolic<=note.diastolic))
    throw Error('Enter both pressure readings with systolic above diastolic.')
  return note
}
export function matches(record, filters) {
  const {from,to,search}=filters
  if ((from && record.day<from) || (to && record.day>to)) return false
  const terms=['doctor','hospital','specialization']
  if (terms.some(k=>filters[k] && record[k]!==filters[k])) return false
  const text=[...terms.map(k=>record[k]),record.diagnosis,record.symptoms,record.details?.treatment,
    ...record.amendments?.map(m=>m.correction) || []].join(' ').toLowerCase()
  return !search || text.includes(search.trim().toLowerCase())
}
export function sharingLabel(visit) {
  if (visit.access==='GRANTED' && Date.parse(visit.expires_at)<=Date.now()) return 'EXPIRED'
  return visit.access
}
