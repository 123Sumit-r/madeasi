import { apiRequest } from './apiClient'

export async function registerUser({ email, phone, password, role }) {
  return apiRequest('/v1/auth/register', {
    method: 'POST',
    body: {
      email,
      phone,
      password,
      role: role || 'PATIENT',
    },
    skipAuth: true,
  })
}

export async function loginUser({ identifier, password }) {
  return apiRequest('/v1/auth/login', {
    method: 'POST',
    body: {
      identifier,
      password,
    },
    skipAuth: true,
  })
}

export async function fetchCurrentUser(token) {
  return apiRequest('/v1/auth/me', {
    method: 'GET',
    token,
  })
}

export async function createPatientProfile(patientPayload, token) {
  return apiRequest('/v1/patients', {
    method: 'POST',
    body: patientPayload,
    token,
  })
}
