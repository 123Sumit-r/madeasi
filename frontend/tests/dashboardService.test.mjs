import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assessSymptomsTriage,
  bookAppointment,
  cancelAppointment,
  loadPatientDashboardData,
  rescheduleAppointment,
} from '../src/services/dashboardService.js'

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

test('dashboardService appointment booking, cancel, and reschedule hit expected REST endpoints', async () => {
  const calls = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null })
    if (url.endsWith('/v1/appointments') && init.method === 'POST') {
      return jsonResponse({ id: 55, status: 'BOOKED', tokenNumber: 1 }, 201)
    }
    if (url.endsWith('/v1/appointments/55/reschedule')) {
      return jsonResponse({ id: 55, appointmentDate: '2026-12-20', slotTime: '10:30:00' })
    }
    if (url.endsWith('/v1/appointments/55/cancel')) {
      return jsonResponse({ id: 55, status: 'CANCELLED' })
    }
    return jsonResponse({}, 404)
  }

  try {
    const booked = await bookAppointment({
      patientId: 10,
      hospitalId: 2,
      doctorId: 3,
      appointmentDate: '2026-12-19',
      slotTime: '09:30:00',
    })
    assert.equal(booked.id, 55)
    assert.equal(booked.status, 'BOOKED')

    const rescheduled = await rescheduleAppointment(55, {
      appointmentDate: '2026-12-20',
      slotTime: '10:30:00',
    })
    assert.equal(rescheduled.slotTime, '10:30:00')

    const cancelled = await cancelAppointment(55)
    assert.equal(cancelled.status, 'CANCELLED')

    assert.equal(calls.length, 3)
    assert.equal(calls[0].method, 'POST')
    assert.equal(calls[1].method, 'PATCH')
    assert.equal(calls[2].method, 'PATCH')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('dashboardService AI triage assessment and patient data loader aggregate API responses cleanly', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (url.endsWith('/v1/ai-triage/assess')) {
      return jsonResponse({
        triage: { id: 9, predictedUrgency: 'HIGH', recommendedDepartment: 'Cardiology' },
        guidanceSummary: 'Preliminary routing guidance',
        aiServiceAvailable: false,
        fallbackUsed: true,
        disclaimer: 'Preliminary AI triage guidance only — not a medical diagnosis.',
      })
    }
    if (url.endsWith('/v1/patients/user/1')) {
      return jsonResponse({ id: 10, fullName: 'Asha Verma', madeasiHealthId: 'MQ-1001' })
    }
    if (url.includes('/v1/appointments/patient/10')) {
      return jsonResponse({ content: [{ id: 55, status: 'BOOKED' }] })
    }
    if (url.includes('/v1/ai-triage/patient/10')) {
      return jsonResponse({ content: [{ id: 9, predictedUrgency: 'HIGH' }] })
    }
    return jsonResponse({ content: [] })
  }

  try {
    const triage = await assessSymptomsTriage({ patientId: 10, symptoms: 'chest discomfort' })
    assert.equal(triage.fallbackUsed, true)
    assert.match(triage.disclaimer, /not a medical diagnosis/i)

    const bundle = await loadPatientDashboardData(1)
    assert.equal(bundle.patient.id, 10)
    assert.equal(bundle.appointments.length, 1)
    assert.equal(bundle.triageHistory.length, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})
