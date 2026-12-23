export const gender = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other', PREFER_NOT_TO_SAY: 'Prefer not to say' }
export const blood = {
  A_POSITIVE: 'A+', A_NEGATIVE: 'A−', B_POSITIVE: 'B+', B_NEGATIVE: 'B−',
  AB_POSITIVE: 'AB+', AB_NEGATIVE: 'AB−', O_POSITIVE: 'O+', O_NEGATIVE: 'O−', UNKNOWN: 'Unknown',
}

export function ageAt(dob, now = new Date()) {
  if (!dob) return null
  const [year, month, day] = dob.split('-').map(Number)
  const before = now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day)
  const age = now.getFullYear() - year - Number(before)
  return age >= 0 ? age : null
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
