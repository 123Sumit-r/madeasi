import { ApiError, apiRequest } from './apiClient.js'
import { accounts } from '../account/policy.js'

async function getOptional(path) {
  try {
    return await apiRequest(path)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null
    }
    throw error
  }
}

export async function searchHospitals(name = '') {
  const res = await apiRequest(`/v1/hospitals/search?name=${encodeURIComponent(name)}&size=20`)
  return res?.content || []
}

export async function getAvailableDoctorsByHospital(hospitalId) {
  const res = await apiRequest(`/v1/doctors/hospital/${hospitalId}/available`)
  return Array.isArray(res) ? res : []
}

export async function getAvailableSlots(hospitalId, doctorId, dateIso) {
  const res = await apiRequest(
    `/v1/appointments/availability?hospitalId=${hospitalId}&doctorId=${doctorId}&date=${encodeURIComponent(dateIso)}`
  )
  return Array.isArray(res) ? res : []
}

export async function bookAppointment(payload) {
  return apiRequest('/v1/appointments', {
    method: 'POST',
    body: payload,
  })
}

export async function cancelAppointment(appointmentId) {
  return apiRequest(`/v1/appointments/${appointmentId}/cancel`, {
    method: 'PATCH',
  })
}

export async function rescheduleAppointment(appointmentId, payload) {
  return apiRequest(`/v1/appointments/${appointmentId}/reschedule`, {
    method: 'PATCH',
    body: payload,
  })
}

export async function assessSymptomsTriage(payload) {
  return apiRequest('/v1/ai-triage/assess', {
    method: 'POST',
    body: payload,
  })
}

export async function grantPatientConsent(payload) {
  return apiRequest('/v1/patient-consents', {
    method: 'POST',
    body: payload,
  })
}

export async function markNotificationRead(notificationId) {
  return apiRequest(`/v1/notifications/${notificationId}/read`, {
    method: 'PATCH',
  })
}

export async function loadPatientDashboardData(userId, profile) {
  const patient = profile || await getOptional(`/v1/patients/user/${userId}`)
  if (!patient) {
    return {
      patient: null,
      appointments: [],
      healthRecords: [],
      consents: [],
      payments: [],
      diagnosticReports: [],
      triageHistory: [],
      notifications: [],
    }
  }
  const [
    appointments,
    healthRecords,
    consents,
    payments,
    diagnosticReports,
    triageHistory,
    notifications,
  ] = await Promise.all([
    profile ? null : apiRequest(`/v1/appointments/patient/${patient.id}?size=15`),
    profile ? null : apiRequest(`/v1/health-records/patient/${patient.id}?size=15`),
    apiRequest(`/v1/patient-consents/patient/${patient.id}?size=15`),
    apiRequest(`/v1/payments/patient/${patient.id}?size=15`),
    apiRequest(`/v1/diagnostic-reports/patient/${patient.id}?size=15`),
    apiRequest(`/v1/ai-triage/patient/${patient.id}?size=15`),
    apiRequest(`/v1/notifications/user/${userId}?size=15`),
  ])
  return {
    patient,
    appointments: appointments?.content || [],
    healthRecordCount: healthRecords?.totalElements,
    diagnosticReportCount: diagnosticReports?.totalElements,
    healthRecords: healthRecords?.content || [],
    consents: consents?.content || [],
    payments: payments?.content || [],
    diagnosticReports: diagnosticReports?.content || [],
    triageHistory: triageHistory?.content || [],
    notifications: notifications?.content || [],
  }
}

export async function revokePatientConsent(consentId) {
  return apiRequest(`/v1/patient-consents/${consentId}/revoke`, { method: 'PATCH' })
}

export async function loadDoctorDashboardData(userId, dateIso) {
  const doctor = await getOptional(`/v1/doctors/user/${userId}`)
  if (!doctor) {
    return { doctor: null, queue: [], reports: [], notifications: [] }
  }
  const [queue, reports, notifications] = await Promise.all([
    apiRequest(
      `/v1/appointments/queue?hospitalId=${doctor.hospitalId}&doctorId=${doctor.id}&date=${encodeURIComponent(dateIso)}&activeOnly=false`
    ),
    apiRequest(`/v1/diagnostic-reports/doctor/${doctor.id}?size=15`),
    apiRequest(`/v1/notifications/user/${userId}?size=10`),
  ])
  return {
    doctor,
    queue: Array.isArray(queue) ? queue : [],
    reports: reports?.content || [],
    notifications: notifications?.content || [],
  }
}

export async function getAuthorizedPatientDetails(patientId) {
  return apiRequest(`/v1/patients/${patientId}`)
}

export async function createHealthRecord(payload) {
  return apiRequest('/v1/health-records', {
    method: 'POST',
    body: payload,
  })
}

export async function orderDiagnosticReport(payload) {
  return apiRequest('/v1/diagnostic-reports', {
    method: 'POST',
    body: payload,
  })
}

export async function updateAppointmentStatus(appointmentId, status) {
  return apiRequest(`/v1/appointments/${appointmentId}/status`, {
    method: 'PATCH',
    body: { status },
  })
}

export async function loadHospitalAdminData(adminUserId, dateIso) {
  const hospitals = await apiRequest(`/v1/hospitals/admin/${adminUserId}`)
  const hospitalList = Array.isArray(hospitals) ? hospitals : []
  if (hospitalList.length === 0) {
    return {
      hospitals: [],
      selectedHospital: null,
      doctors: [],
      services: [],
      payments: [],
      appointments: [],
    }
  }
  const primary = hospitalList[0]
  const [doctors, services, payments, appointments] = await Promise.all([
    apiRequest(`/v1/doctors/hospital/${primary.id}?size=20`),
    apiRequest(`/v1/hospital-services/hospital/${primary.id}?size=20`),
    apiRequest(`/v1/payments/hospital/${primary.id}?size=20`),
    apiRequest(`/v1/appointments/hospital/${primary.id}?date=${encodeURIComponent(dateIso)}&size=20`),
  ])
  return {
    hospitals: hospitalList,
    selectedHospital: primary,
    doctors: doctors?.content || [],
    services: services?.content || [],
    payments: payments?.content || [],
    appointments: appointments?.content || [],
  }
}

export async function updateHospitalBedCapacity(hospitalId, payload) {
  return apiRequest(`/v1/hospitals/${hospitalId}/beds`, {
    method: 'PATCH',
    body: payload,
  })
}

export async function toggleDoctorAvailability(doctorId, available) {
  return apiRequest(`/v1/doctors/${doctorId}/availability`, {
    method: 'PATCH',
    body: { value: available },
  })
}

export async function createHospitalService(payload) {
  return apiRequest('/v1/hospital-services', {
    method: 'POST',
    body: payload,
  })
}

export async function updateHospitalServiceAvailability(serviceId, payload) {
  return apiRequest(`/v1/hospital-services/${serviceId}/availability`, {
    method: 'PATCH',
    body: payload,
  })
}

export async function loadSystemAdminData(role = 'PATIENT', action = 'VIEW') {
  const [users, auditLogs, hospitals] = await Promise.all([
    apiRequest(`/v1/users?role=${encodeURIComponent(role)}&activeOnly=false&size=15`),
    apiRequest(`/v1/audit-logs/action/${encodeURIComponent(action)}?size=15`),
    searchHospitals(''),
  ])
  const list=users?.content||[]
  const verified=accounts && list.length
    ? await apiRequest('/v1/auth/verification-overview?ids='+list.map(u=>u.id).join(','))
    : {}
  return {
    users: accounts?list.map(u=>({...u,emailVerified:verified[u.id]===true})):list,
    auditLogs: auditLogs?.content || [],
    hospitals,
  }
}

export async function updateUserVerification(userId, value) {
  return apiRequest(`/v1/users/${userId}/verification`, {
    method: 'PATCH',
    body: { value },
  })
}

export async function updateUserActiveStatus(userId, value) {
  return apiRequest(`/v1/users/${userId}/status`, {
    method: 'PATCH',
    body: { value },
  })
}
