export const ROLE_DASHBOARD_PATHS = {
  PATIENT: '/dashboard/patient',
  DOCTOR: '/dashboard/doctor',
  HOSPITAL_ADMIN: '/dashboard/hospital',
  SYSTEM_ADMIN: '/dashboard/admin',
  LAB_STAFF: '/dashboard/doctor',
}

export const ROLE_LABELS = {
  PATIENT: 'Patient',
  DOCTOR: 'Doctor',
  HOSPITAL_ADMIN: 'Hospital Administrator',
  SYSTEM_ADMIN: 'System Administrator',
  LAB_STAFF: 'Lab Staff',
}

export function getDashboardPathForRole(role) {
  return ROLE_DASHBOARD_PATHS[role] || '/dashboard/patient'
}

export function getRoleLabel(role) {
  return ROLE_LABELS[role] || 'User'
}
