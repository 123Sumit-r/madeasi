export const gender = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other', PREFER_NOT_TO_SAY: 'Prefer not to say' }
export const blood = {
  A_POSITIVE: 'A+', A_NEGATIVE: 'A−', B_POSITIVE: 'B+', B_NEGATIVE: 'B−',
  AB_POSITIVE: 'AB+', AB_NEGATIVE: 'AB−', O_POSITIVE: 'O+', O_NEGATIVE: 'O−', UNKNOWN: 'Unknown',
}

export function extractDob(raw) {
  if (!raw || typeof raw !== 'string') return ''
  const iso = raw.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const check = new Date(Date.UTC(y, m - 1, d))
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d || y < 1900) {
    return ''
  }
  return iso
}

export function ageAt(dob, now = new Date()) {
  const iso = extractDob(dob)
  if (!iso) return null
  const [year, month, day] = iso.split('-').map(Number)
  const before = now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day)
  const age = now.getFullYear() - year - Number(before)
  return age >= 0 ? age : null
}

export function formatPatientAge(profile, now = new Date()) {
  const iso = extractDob(profile?.date_of_birth || profile?.dateOfBirth)
  const years = ageAt(iso, now)
  if (years == null) {
    const raw = profile?.age
    return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 130 ? `${raw} yrs` : 'Not provided'
  }
  if (years >= 1) return `${years} yrs`
  const [y, m, d] = iso.split('-').map(Number)
  const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) - Number(now.getDate() < d)
  if (months >= 1) return `${months} ${months === 1 ? 'mo' : 'mos'}`
  const dobUtc = Date.UTC(y, m - 1, d)
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.floor((nowUtc - dobUtc) / 86400000)
  return days >= 1 ? '< 1 yr' : 'Not provided'
}

// Completion never depends on sharing a photo, medical history or a guessed blood type.
const required = {
  fullName: 'Full name', dateOfBirth: 'Date of birth', gender: 'Gender', email: 'Registered email',
  phone: 'Phone number', address: 'Address', emergencyContactName: 'Contact name',
  emergencyRelationship: 'Relationship', emergencyContactPhone: 'Emergency phone',
}
export function completion(values) {
  const keys = Object.keys(required)
  const missing = keys.filter(key => !values[key]?.trim()).map(key => required[key])
  return { missing, percent: Math.round(100 * (keys.length - missing.length) / keys.length) }
}

export function editPayload(values, photo) {
  const clean = key => values[key]?.trim() || ''
  return {
    details: {
      fullName: clean('fullName'), bloodGroup: values.bloodGroup || 'UNKNOWN',
      emergencyContactName: clean('emergencyContactName'), emergencyContactPhone: clean('emergencyContactPhone'),
      address: clean('address'), allergiesSummary: clean('allergiesSummary'), chronicConditions: clean('chronicConditions'),
    },
    dateOfBirth: values.dateOfBirth, gender: values.gender, phone: clean('phone'),
    emergencyRelationship: clean('emergencyRelationship'), currentMedications: clean('currentMedications'), photo,
    previousSurgeries: clean('previousSurgeries'), familyHistory: clean('familyHistory'),
  }
}
