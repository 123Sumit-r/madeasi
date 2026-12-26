export const ROLE_DASHBOARD_PATHS = {
  LAB_TECHNICIAN: '/dashboard/lab',
  RECEPTIONIST: '/dashboard/reception',
  PATIENT: '/dashboard/patient',
  DOCTOR: '/dashboard/doctor',
  HOSPITAL_ADMIN: '/dashboard/hospital',
  SYSTEM_ADMIN: '/dashboard/admin',
  LAB_STAFF: '/dashboard/doctor',
}

export const ROLE_LABELS = {
  LAB_TECHNICIAN: 'Laboratory Technician',
  RECEPTIONIST: 'Receptionist',
  PATIENT: 'Patient',
  DOCTOR: 'Doctor',
  HOSPITAL_ADMIN: 'Hospital Administrator',
  SYSTEM_ADMIN: 'System Administrator',
  LAB_STAFF: 'Lab Staff',
}

export function getDashboardPathForRole(role) {
  return ROLE_DASHBOARD_PATHS[role] || '/dashboard/patient'
}

export function postLoginPath(user, from, localAccounts) {
  if (['RECEPTIONIST','LAB_TECHNICIAN'].includes(user.role)) return getDashboardPathForRole(user.role)
  if (user.emailVerificationRequired) return '/verification-pending'
  // The doctor layout checks the authenticated listing before it renders a destination.
  if (localAccounts && user.role === 'DOCTOR') return '/dashboard'
  if (from === '/doctor/onboarding' || from === '/verification-pending') return getDashboardPathForRole(user.role)
  return from || getDashboardPathForRole(user.role)
}

export function getRoleLabel(role) {
  return ROLE_LABELS[role] || 'User'
}
