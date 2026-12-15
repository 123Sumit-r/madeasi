import assert from 'node:assert/strict'
import test from 'node:test'
import { getDashboardPathForRole, getRoleLabel } from '../src/utils/authRoutes.js'

function base64Url(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function isJwtExpiredDirect(token) {
  if (!token || typeof token !== 'string') return true
  const parts = token.split('.')
  if (parts.length !== 3) return true
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'))
    if (typeof payload.exp !== 'number') return false
    return payload.exp * 1000 <= Date.now()
  } catch {
    return true
  }
}

test('role dashboard routing maps all MADEASI roles accurately', () => {
  assert.equal(getDashboardPathForRole('PATIENT'), '/dashboard/patient')
  assert.equal(getDashboardPathForRole('DOCTOR'), '/dashboard/doctor')
  assert.equal(getDashboardPathForRole('HOSPITAL_ADMIN'), '/dashboard/hospital')
  assert.equal(getDashboardPathForRole('SYSTEM_ADMIN'), '/dashboard/admin')
  assert.equal(getRoleLabel('HOSPITAL_ADMIN'), 'Hospital Administrator')
})

test('JWT expiration helper accepts future exp and rejects past or malformed tokens', () => {
  const futureToken = `${base64Url({ alg: 'HS256' })}.${base64Url({
    sub: 'a@b.com',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.sig`
  const expiredToken = `${base64Url({ alg: 'HS256' })}.${base64Url({
    sub: 'a@b.com',
    exp: Math.floor(Date.now() / 1000) - 60,
  })}.sig`

  assert.equal(isJwtExpiredDirect(futureToken), false)
  assert.equal(isJwtExpiredDirect(expiredToken), true)
  assert.equal(isJwtExpiredDirect('not-a-jwt'), true)
})
