export const beta = import.meta.env?.VITE_BETA === 'true'
export const categories = {
  UI_UX: 'UI/UX', PERFORMANCE: 'Performance', AUTHENTICATION: 'Authentication',
  APPOINTMENT_BOOKING: 'Appointment booking', HOSPITAL_DISCOVERY: 'Hospital discovery',
  DOCTOR_DISCOVERY: 'Doctor discovery', AI_TRIAGE: 'AI triage',
  MOBILE_RESPONSIVENESS: 'Mobile responsiveness', OTHER: 'Other',
}
export const dimensions = {
  overall: 'Overall experience', design: 'UI design', usability: 'Ease of use',
  performance: 'Website performance', mobile: 'Mobile responsiveness',
}
export const statuses = ['NEW', 'UNDER_REVIEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
export const demoSymptoms = ['Mild headache', 'Cough and runny nose', 'Severe chest pain and difficulty breathing']
export function demoIdentity(fragment = '') {
  // Only an opaque synthetic ID. The backend alone knows and enforces the mailbox pairing.
  const id = /^#demo=([a-f0-9]{16})$/.exec(fragment)?.[1] ?? crypto.randomUUID().replaceAll('-', '').slice(0, 16)
  return {
    email: 'tester-' + id + '@beta.example.test', phone: 'SIM-' + id,
    fullName: 'Tester ' + id.slice(0, 6), madeasiHealthId: 'DEMO-' + id,
    dateOfBirth: '2000-01-01', gender: 'OTHER', role: 'PATIENT',
    password: crypto.randomUUID(),
  }
}
