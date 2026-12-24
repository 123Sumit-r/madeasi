import { apiRequest } from './apiClient'
import { accounts } from '../account/policy'

async function withStatus(user,token) {
  if (!accounts) return user
  const status=await apiRequest('/v1/auth/verification-status',{token})
  return {...user,...status}
}
async function session(path,options) {
  const auth=await apiRequest(path,options)
  return {...auth,user:await withStatus(auth.user,auth.accessToken)}
}

export async function registerUser({ email, phone, password, role, patient }) {
  return session('/v1/auth/register', {
    method: 'POST',
    body: {
      email,
      phone,
      password,
      role: role || 'PATIENT',
      patient,
    },
    skipAuth: true,
  })
}

export async function loginUser({ identifier, password, newPassword }) {
  return session('/v1/auth/login', {
    method: 'POST',
    body: {
      identifier,
      password,
      newPassword,
    },
    skipAuth: true,
  })
}

export async function fetchCurrentUser(token) {
  return withStatus(await apiRequest('/v1/auth/me', {
    method: 'GET',
    token,
  }),token)
}

export async function createPatientProfile(patientPayload, token) {
  return apiRequest('/v1/patients', {
    method: 'POST',
    body: patientPayload,
    token,
  })
}
