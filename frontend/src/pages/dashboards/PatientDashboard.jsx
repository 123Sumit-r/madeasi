import { useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../services/apiClient'
import { ProfessionalCard } from '../../account/DoctorProfile'
import { DoctorResults, PatientWeek, TodayStatus } from '../../account/PatientAvailability'
import { usePatientCalendar, useEmergencyUpdates } from '../../account/usePatientCalendar'
import { todayIST, visitNames } from '../../account/doctor'
import { Link } from 'react-router-dom'
import Footer from '../../components/Footer'
import Navbar from '../../components/Navbar'
import { useAuth } from '../../context/useAuth'
import {
  assessSymptomsTriage,
  bookAppointment,
  cancelAppointment,
  getAvailableDoctorsByHospital,
  getAvailableSlots,
  grantPatientConsent,
  loadPatientDashboardData,
  markNotificationRead,
  rescheduleAppointment,
  revokePatientConsent,
  searchHospitals,
} from '../../services/dashboardService'

import { beta, demoSymptoms } from '../../beta/config'
import { FeedbackLink } from '../../beta/Welcome'
import { accounts } from '../../account/policy'
import { EmailBadge } from '../../account/Verification'

const localCalendar = accounts && !beta
const todayIso = localCalendar ? todayIST : () => new Date().toISOString().split('T')[0]

const formatSlotLabel = (slot) => (slot ? String(slot).slice(0, 5) : 'Walk-in')

const isActiveAppointment = status => ['BOOKED', 'WAITING', 'EMERGENCY_LEAVE'].includes(status)
const mergeById = (first, rest) => {
  const ids = new Set(first.map(item => item.id))
  return [...first, ...rest.filter(item => !ids.has(item.id))]
}

function PatientDashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMessage, setActionMessage] = useState('')

  // Booking workflow state
  const [hospitalQuery, setHospitalQuery] = useState('')
  const [hospitals, setHospitals] = useState([])
  const [legacyDoctors, setDoctors] = useState([])
  const [legacySlots, setSlots] = useState([])
  const [professional, setProfessional] = useState(null)
  const slotRead = useRef(0)
  const moveRead = useRef(0)
  const [legacyLoaded, setSlotsLoaded] = useState(false)
  const [bookingForm, setBookingForm] = useState({
    hospitalId: '',
    doctorId: '',
    appointmentDate: todayIso(),
    slotTime: '',
    appointmentType: 'REGULAR_OPD',
    chiefComplaint: '',
  })
  const [bookingBusy, setBookingBusy] = useState(false)
  const { value: updates, refresh: refreshUpdates, error: updatesError } = useEmergencyUpdates(localCalendar && data?.patient?.id)
  const { calendar, refresh, error: calendarError } = usePatientCalendar(
    localCalendar && bookingForm.hospitalId, bookingForm.doctorId, bookingForm.appointmentDate)
  const doctors = localCalendar ? (calendar?.doctors || []) : legacyDoctors
  const chosen = doctors.find(d => String(d.id) === bookingForm.doctorId)
  const day = calendar?.days.find(d => d.date === bookingForm.appointmentDate)
  const slots = localCalendar ? (day?.available || []) : legacySlots
  const slotsLoaded = localCalendar ? Boolean(calendar) : legacyLoaded
  const visitTypes = calendar?.types.length ? calendar.types : Object.keys(visitNames)
  const visitType = visitTypes.includes(bookingForm.appointmentType) ? bookingForm.appointmentType : visitTypes[0]
  const [slotConflict, setSlotConflict] = useState(false)

  // Reschedule workflow state
  const [rescheduleTargetId, setRescheduleTargetId] = useState(null)
  const [rescheduleDate, setRescheduleDate] = useState(todayIso())
  const [rescheduleSlots, setRescheduleSlots] = useState([])
  const [rescheduleSlotTime, setRescheduleSlotTime] = useState('')
  const [rescheduleBusy, setRescheduleBusy] = useState(false)

  // AI triage state
  const [triageForm, setTriageForm] = useState({
    symptoms: '',
    ageGroup: 'ADULT',
    durationDays: '2',
    severitySelfRating: '2',
  })
  const [triageResult, setTriageResult] = useState(null)
  const [triageBusy, setTriageBusy] = useState(false)

  // Consent grant form
  const [consentForm, setConsentForm] = useState({
    hospitalId: '',
    consentScope: 'FULL_HISTORY',
  })
  const [consentBusy, setConsentBusy] = useState(false)

  const refreshDashboard = async () => {
    if (!user?.id) return
    const payload = await loadPatientDashboardData(user.id)
    setData(payload)
    if (localCalendar) refreshUpdates()
  }

  useEffect(() => {
    if (!user?.id) return
    let active = true

    Promise.all([loadPatientDashboardData(user.id), searchHospitals('')])
      .then(([payload, hospitalList]) => {
        if (!active) return
        setData(payload)
        setHospitals(hospitalList || [])
        if (hospitalList?.length > 0) {
          const firstId = String(hospitalList[0].id)
          setBookingForm((prev) => ({ ...prev, hospitalId: prev.hospitalId || firstId }))
          setConsentForm((prev) => ({ ...prev, hospitalId: prev.hospitalId || firstId }))
        }
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load patient dashboard')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [user?.id])

  // The initial hospital is selected after the hospital search completes. Load its
  // doctors from the selected id as well as after a manual hospital change.
  useEffect(() => {
    if (localCalendar || !bookingForm.hospitalId) {
      return undefined
    }

    let active = true
    getAvailableDoctorsByHospital(Number(bookingForm.hospitalId))
      .then((list) => {
        if (active) setDoctors(list || [])
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load doctors for selected hospital')
      })

    return () => {
      active = false
    }
  }, [bookingForm.hospitalId])

  const handleHospitalSearch = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const results = await searchHospitals(hospitalQuery.trim())
      setHospitals(results || [])
      setConsentForm((prev) =>
        results?.some((h) => String(h.id) === prev.hospitalId) ? prev : { ...prev, hospitalId: '' }
      )
      handleHospitalChange(results?.length ? String(results[0].id) : '')
      if (!results?.length) setError('No hospitals found. Try another name.')
    } catch (err) {
      setError(err.message || 'Hospital search failed')
    }
  }

  const handleHospitalChange = (hospitalId) => {
    slotRead.current++
    setProfessional(null)
    setSlotConflict(false)
    // The loading effect only runs when the hospital actually changes.
    if (hospitalId !== bookingForm.hospitalId) setDoctors([])
    setBookingForm((prev) => ({ ...prev, hospitalId, doctorId: '', slotTime: '' }))
    setSlots([])
    setSlotsLoaded(false)
  }

  const handleDoctorOrDateChange = async (nextHospitalId, nextDoctorId, nextDate) => {
    const read = ++slotRead.current
    setSlotConflict(false)
    if (localCalendar) {
      setBookingForm(prev => ({ ...prev, slotTime: '' }))
      refresh()
      if (String(professional?.id) === nextDoctorId) return
      setProfessional(null)
      if (!nextDoctorId) return
      try {
        const doctor = await apiRequest('/v1/doctors/' + nextDoctorId + '/profile')
        if (read === slotRead.current) setProfessional(doctor)
      } catch (err) {
        if (read === slotRead.current) setError(err.message)
      }
      return
    }
    setSlots([])
    setSlotsLoaded(false)
    if (!nextHospitalId || !nextDoctorId || !nextDate) return
    try {
      const openSlots = await getAvailableSlots(Number(nextHospitalId), Number(nextDoctorId), nextDate)
      if (slotRead.current !== read) return
      setSlots(openSlots || [])
      setSlotsLoaded(true)
    } catch (err) {
      if (slotRead.current === read) {
        setSlotsLoaded(true)
        setError(err.message || 'Failed to check available appointment slots')
      }
    }
  }

  const chooseDoctor = doctorId => {
    setBookingForm(prev => ({ ...prev, doctorId, slotTime: '' }))
    handleDoctorOrDateChange(bookingForm.hospitalId, doctorId, bookingForm.appointmentDate)
  }

  const chooseDate = appointmentDate => {
    setBookingForm(prev => ({ ...prev, appointmentDate, slotTime: '' }))
    handleDoctorOrDateChange(bookingForm.hospitalId, bookingForm.doctorId, appointmentDate)
  }

  const handleBookAppointment = async (e) => {
    e.preventDefault()
    if (!data?.patient?.id) return
    if (localCalendar && !slots.includes(bookingForm.slotTime)) {
      setError('Choose an available appointment time.')
      return
    }
    if (!bookingForm.hospitalId || !bookingForm.doctorId || !bookingForm.appointmentDate) {
      setError('Select a hospital, doctor, and appointment date before booking.')
      return
    }
    setBookingBusy(true)
    setError('')
    setActionMessage('')
    try {
      const created = await bookAppointment({
        patientId: data.patient.id,
        hospitalId: Number(bookingForm.hospitalId),
        doctorId: Number(bookingForm.doctorId),
        appointmentDate: bookingForm.appointmentDate,
        slotTime: bookingForm.slotTime || null,
        appointmentType: visitType,
        isEmergencyPriority: visitType === 'EMERGENCY_PRIORITY',
        chiefComplaint: beta ? 'Demo visit' : bookingForm.chiefComplaint.trim() || 'General consultation',
      })
      await refreshDashboard()
      await handleDoctorOrDateChange(
        bookingForm.hospitalId,
        bookingForm.doctorId,
        bookingForm.appointmentDate
      )
      setBookingForm((prev) => ({ ...prev, slotTime: '', chiefComplaint: '' }))
      setActionMessage(
        `Appointment booked cleanly for ${created.appointmentDate} (Token #${created.tokenNumber ?? '-'}).`
      )
    } catch (err) {
      if ((err.status === 409 || (localCalendar && err.status === 400)) && bookingForm.slotTime) {
        setBookingForm((prev) => ({ ...prev, slotTime: '' }))
        await handleDoctorOrDateChange(
          bookingForm.hospitalId,
          bookingForm.doctorId,
          bookingForm.appointmentDate
        )
        if (err.status === 409) setSlotConflict(true)
        else setError(err.message)
      } else {
        setError(err.message || 'Could not book appointment')
      }
    } finally {
      setBookingBusy(false)
    }
  }

  const handleCancelAppointment = async (appointmentId) => {
    setError('')
    setActionMessage('')
    try {
      await cancelAppointment(appointmentId)
      await refreshDashboard()
      if (localCalendar) await handleDoctorOrDateChange(bookingForm.hospitalId, bookingForm.doctorId, bookingForm.appointmentDate)
      setActionMessage('Appointment cancelled and slot released.')
    } catch (err) {
      setError(err.message || 'Could not cancel appointment')
    }
  }

  const openReschedule = async (appt) => {
    setRescheduleTargetId(appt.id)
    setError('')
    if (appt.status === 'EMERGENCY_LEAVE') {
      const read = ++moveRead.current
      setRescheduleSlots([])
      setRescheduleSlotTime('')
      try {
        const available = await apiRequest('/v1/doctors/hospital/' + appt.hospitalId + '/calendar?doctorId=' + appt.doctorId)
        if (read !== moveRead.current) return
        if (!available.next) {
          setRescheduleDate(todayIso())
          setError('No upcoming slots for this doctor. Check again later or cancel the appointment.')
          return
        }
        await handleRescheduleDateChange(appt, available.next.slice(0, 10))
      } catch (err) { setError(err.message) }
      return
    }
    await handleRescheduleDateChange(appt, appt.appointmentDate >= todayIso() ? appt.appointmentDate : todayIso())
  }

  const handleRescheduleDateChange = async (appt, nextDate) => {
    const read = ++moveRead.current
    setRescheduleSlots([])
    setRescheduleDate(nextDate)
    setRescheduleSlotTime('')
    if (!nextDate) return
    try {
      const available = await getAvailableSlots(appt.hospitalId, appt.doctorId, nextDate)
      if (read === moveRead.current) setRescheduleSlots(available || [])
    } catch (err) {
      if (read === moveRead.current) setError(err.message || 'Could not load slots for selected date')
    }
  }

  const handleConfirmReschedule = async (appointmentId) => {
    if (!rescheduleDate || !rescheduleSlotTime) {
      setError('Pick both a date and an available time slot to reschedule.')
      return
    }
    setRescheduleBusy(true)
    setError('')
    setActionMessage('')
    try {
      const updated = await rescheduleAppointment(appointmentId, {
        appointmentDate: rescheduleDate,
        slotTime: rescheduleSlotTime,
      })
      setRescheduleTargetId(null)
      await refreshDashboard()
      if (localCalendar) await handleDoctorOrDateChange(bookingForm.hospitalId, bookingForm.doctorId, bookingForm.appointmentDate)
      setActionMessage(
        `Appointment rescheduled to ${updated.appointmentDate} at ${formatSlotLabel(updated.slotTime)}.`
      )
    } catch (err) {
      const visit = appointments.find(item => item.id === appointmentId)
      if (localCalendar && visit && [400, 409].includes(err.status)) {
        await handleRescheduleDateChange(visit, rescheduleDate)
      }
      setError(err.message || 'Could not reschedule appointment')
    } finally {
      setRescheduleBusy(false)
    }
  }

  const handleAssessTriage = async (e) => {
    e.preventDefault()
    if (!data?.patient?.id) return
    setTriageResult(null)
    if (!triageForm.symptoms.trim()) {
      setError('Describe your symptoms to run preliminary AI triage.')
      return
    }
    setTriageBusy(true)
    setError('')
    setActionMessage('')
    try {
      const result = await assessSymptomsTriage({
        patientId: data.patient.id,
        symptoms: triageForm.symptoms.trim(),
        ageGroup: triageForm.ageGroup.trim() || undefined,
        durationDays: triageForm.durationDays === '' ? undefined : Number(triageForm.durationDays),
        severitySelfRating: Number(triageForm.severitySelfRating) || undefined,
      })
      setTriageResult(result)
      await refreshDashboard()
      setTriageForm((prev) => ({ ...prev, symptoms: '' }))
    } catch (err) {
      setError(err.message || 'Preliminary AI triage failed')
    } finally {
      setTriageBusy(false)
    }
  }

  const handleGrantConsent = async (e) => {
    e.preventDefault()
    if (!data?.patient?.id || !consentForm.hospitalId) {
      setError('Select a hospital before granting consent.')
      return
    }
    setConsentBusy(true)
    setError('')
    setActionMessage('')
    try {
      await grantPatientConsent({
        patientId: data.patient.id,
        hospitalId: Number(consentForm.hospitalId),
        consentScope: consentForm.consentScope,
      })
      await refreshDashboard()
      setActionMessage('Hospital consent granted.')
    } catch (err) {
      setError(err.message || 'Failed to grant consent')
    } finally {
      setConsentBusy(false)
    }
  }

  const handleRevokeConsent = async (consentId) => {
    setError('')
    setActionMessage('')
    try {
      await revokePatientConsent(consentId)
      await refreshDashboard()
      setActionMessage('Patient consent revoked.')
    } catch (err) {
      setError(err.message || 'Failed to revoke consent')
    }
  }

  const handleMarkNotificationRead = async (notificationId) => {
    setError('')
    try {
      await markNotificationRead(notificationId)
      await refreshDashboard()
    } catch (err) {
      setError(err.message || 'Failed to update notification status')
    }
  }

  const appointments = mergeById(updates?.affected || [], updates?.appointments || data?.appointments || [])
  const affected = appointments.filter(a => a.status === 'EMERGENCY_LEAVE')
  const healthRecords = data?.healthRecords || []
  const diagnosticReports = data?.diagnosticReports || []
  const payments = data?.payments || []
  const triageHistory = data?.triageHistory || []
  const consents = data?.consents || []
  const notifications = mergeById(updates?.notices || [], data?.notifications || [])
    .sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))

  const activeAppointmentsCount = appointments.filter((a) => isActiveAppointment(a.status)).length
  const unreadNotificationsCount = notifications.filter((n) => !n.readAt).length

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFC]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#123B70] to-[#0D9488] p-8 text-white shadow-lg">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              Patient Portal
            </span>
            <h1 className="mt-3 wrap-anywhere font-['Plus_Jakarta_Sans'] text-3xl font-extrabold">
              {data?.patient?.fullName || user?.email}
            </h1>
            {accounts && <EmailBadge user={user}/>}
            <p className="mt-1 text-sm text-teal-100">
              MADEASI Health ID: {data?.patient?.madeasiHealthId || 'Profile initializing'}
            </p>
            {beta && <div className="mt-4"><FeedbackLink light /></div>}
            {accounts && !beta && <Link to="/profile" className="mt-4 inline-flex rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#123B70] hover:bg-teal-50">Manage profile</Link>}
          </div>

          {affected.length > 0 && <div role="alert" className="mt-5 rounded-2xl border border-red-300 bg-red-50 p-5 text-red-900">
            <h2 className="text-lg font-bold">Emergency leave · appointment affected</h2>
            <p className="mt-1 text-sm">Your doctor is unavailable. Your reservation is still held. Choose a new time or cancel below.</p>
            {affected.map(a => <a key={a.id} href={'#visit-' + a.id} className="mt-2 block text-sm font-bold underline">
              Review appointment · {a.appointmentDate} at {formatSlotLabel(a.slotTime)}
            </a>)}
          </div>}
          {updatesError && <p role="alert" className="mt-4 text-red-700">Could not refresh emergency updates. <button className="underline" onClick={refreshUpdates}>Retry</button></p>}
          {error && (
            <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {actionMessage && (
            <div className="mt-6 rounded-2xl border border-teal-200 bg-teal-50 px-5 py-4 text-sm text-teal-800">
              {actionMessage}
            </div>
          )}

          {loading ? (
            <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
              Loading patient care workspace...
            </div>
          ) : (
            <>
              <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Active Appointments
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-[#123B70]">
                    {activeAppointmentsCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Health Records
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-teal-700">
                    {healthRecords.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Diagnostic Reports
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-slate-900">
                    {diagnosticReports.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Unread Alerts
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-amber-600">
                    {unreadNotificationsCount}
                  </p>
                </div>
              </div>

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* Live Appointment Booking */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Book Outpatient Appointment
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {beta ? 'Fictional providers · Daily 09:00–17:00 · 30-minute demo visits.' : 'Search for a hospital, choose a doctor and select an open slot.'}
                  </p>

                  <form onSubmit={handleHospitalSearch} className="mt-4 flex gap-2">
                    <input
                      type="text"
                      value={hospitalQuery}
                      onChange={(e) => setHospitalQuery(e.target.value)}
                      placeholder="Search hospital name..."
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                    >
                      Search
                    </button>
                  </form>

                  <form onSubmit={handleBookAppointment} className="mt-4 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600">Hospital</label>
                      <select
                        value={bookingForm.hospitalId}
                        onChange={(e) => handleHospitalChange(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="">Select hospital</option>
                        {hospitals.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name} ({h.city})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Doctor
                        </label>
                        <select
                          value={bookingForm.doctorId}
                          aria-label="Doctor"
                          onChange={e => chooseDoctor(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="">Select doctor</option>
                          {doctors.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.fullName} — {d.specialization}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600">Date</label>
                        <input
                          type="date"
                          min={todayIso()}
                          value={bookingForm.appointmentDate}
                          aria-label="Appointment date"
                          onChange={e => chooseDate(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    {localCalendar && bookingForm.hospitalId && (calendarError
                      ? <p role="alert" className="text-sm text-red-700">{calendarError} <button type="button" onClick={refresh} className="underline">Retry</button></p>
                      : !calendar ? <p role="status" className="text-sm text-slate-600">Checking availability…</p>
                      : <>
                        <DoctorResults doctors={doctors} selected={bookingForm.doctorId} choose={chooseDoctor}/>
                        {chosen && <div className="space-y-3">
                          {professional && <ProfessionalCard profile={{ ...professional, types: visitTypes }}>
                            <TodayStatus status={chosen.todayStatus} emergency={chosen.emergency}/>
                          </ProfessionalCard>}
                          <PatientWeek calendar={calendar} date={bookingForm.appointmentDate} choose={chooseDate}/>
                        </div>}
                      </>)}
                    {bookingForm.doctorId && (
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-semibold text-slate-600">
                            Available Slots {localCalendar && '· IST'}
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              handleDoctorOrDateChange(
                                bookingForm.hospitalId,
                                bookingForm.doctorId,
                                bookingForm.appointmentDate
                              )
                            }
                            className="text-xs font-semibold text-teal-700 hover:underline"
                          >
                            Refresh Slots
                          </button>
                        </div>
                        {slots.length === 0 ? (
                          <p className="mt-1 text-xs text-slate-500">
                            {calendarError ? 'Slots unavailable until the calendar refreshes.'
                              : !bookingForm.appointmentDate || bookingForm.appointmentDate < todayIso()
                                ? 'Choose today or a future date.'
                                : slotsLoaded ? 'No open slots on this date.' : 'Loading available slots…'}
                          </p>
                        ) : (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {slots.map((slot) => {
                              const selected = bookingForm.slotTime === slot
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  onClick={() => {
                                    setSlotConflict(false)
                                    setBookingForm((prev) => ({ ...prev, slotTime: slot }))
                                  }}
                                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                                    selected
                                      ? 'border-teal-600 bg-teal-600 text-white'
                                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400'
                                  }`}
                                >
                                  {formatSlotLabel(slot)}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Visit Type
                        </label>
                        <select
                          value={visitType}
                          onChange={(e) =>
                            setBookingForm((prev) => ({
                              ...prev,
                              appointmentType: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        >
                          {visitTypes.filter(key => !beta || key !== 'EMERGENCY_PRIORITY')
                            .map(key => <option key={key} value={key}>{visitNames[key]}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          {beta ? 'Simulation' : 'Chief Complaint'}
                        </label>
                        <input
                          type="text"
                          readOnly={beta}
                          value={beta ? 'Demo visit' : bookingForm.chiefComplaint}
                          onChange={(e) =>
                            setBookingForm((prev) => ({
                              ...prev,
                              chiefComplaint: e.target.value,
                            }))
                          }
                          placeholder="Reason for visit"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    {slotConflict && (
                      <p role="alert" className="text-sm font-medium text-red-700">
                        That slot is no longer available. Choose another time.
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={bookingBusy || slotConflict || !data?.patient?.id || (localCalendar && !slots.includes(bookingForm.slotTime))}
                      className="w-full rounded-xl bg-[#123B70] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0f2e57] disabled:opacity-60"
                    >
                      {bookingBusy ? 'Booking...' : 'Confirm Appointment'}
                    </button>
                  </form>
                </section>

                {/* AI Preliminary Triage */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    AI Preliminary Symptom Triage
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {beta ? 'Fictional examples only. This is not a diagnosis. Never use this tool for medical decisions. For an emergency, contact local emergency services immediately.' : 'Provides non-diagnostic routing guidance and urgency estimation only.'}
                  </p>

                  <form onSubmit={handleAssessTriage} className="mt-4 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600">
                        Symptoms Description
                      </label>
                      {beta ? <select aria-label="Fictional symptoms" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        value={triageForm.symptoms} onChange={e=>setTriageForm(prev=>({...prev,symptoms:e.target.value}))}>
                        <option value="">Choose a fictional example</option>
                        {demoSymptoms.map(s=><option key={s}>{s}</option>)}
                      </select> : <textarea
                        rows={3}
                        value={triageForm.symptoms}
                        onChange={(e) =>
                          setTriageForm((prev) => ({ ...prev, symptoms: e.target.value }))
                        }
                        placeholder="Describe symptoms and onset (no personal identifiers needed)..."
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Age Group
                        </label>
                        <select
                          value={triageForm.ageGroup}
                          onChange={(e) =>
                            setTriageForm((prev) => ({ ...prev, ageGroup: e.target.value }))
                          }
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="CHILD">Pediatric</option>
                          <option value="ADULT">Adult</option>
                          <option value="SENIOR">Senior</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Duration (days)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="365"
                          value={triageForm.durationDays}
                          onChange={(e) =>
                            setTriageForm((prev) => ({ ...prev, durationDays: e.target.value }))
                          }
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Severity (1–5)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="5"
                          value={triageForm.severitySelfRating}
                          onChange={(e) =>
                            setTriageForm((prev) => ({
                              ...prev,
                              severitySelfRating: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={triageBusy || !data?.patient?.id}
                      className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
                    >
                      {triageBusy ? 'Assessing...' : 'Run Preliminary Assessment'}
                    </button>
                  </form>

                  {triageResult && (
                    <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          Urgency: {triageResult.triage?.predictedUrgency} •{' '}
                          {triageResult.triage?.recommendedDepartment}
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-teal-800">
                          {triageResult.fallbackUsed ? 'Safe Fallback Used' : 'AI Live Service'}
                        </span>
                      </div>
                      <p className="mt-2 text-slate-700">{triageResult.guidanceSummary}</p>
                      {triageResult.redFlagWarning && (
                        <p className="mt-1 font-semibold text-red-700">
                          {triageResult.redFlagWarning}
                        </p>
                      )}
                      <p className="mt-2 text-[11px] font-medium text-amber-800">
                        {triageResult.disclaimer}
                      </p>
                    </div>
                  )}
                </section>
              </div>

              {/* Appointments List with Cancel / Reschedule */}
              <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                  My Appointments
                </h2>
                {appointments.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No appointments booked yet.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {appointments.map((appt) => (
                      <div
                        key={appt.id}
                        id={'visit-' + appt.id}
                        className={'scroll-mt-24 rounded-2xl border p-4 text-sm ' + (appt.status === 'EMERGENCY_LEAVE' ? 'border-red-200 bg-red-50' : 'border-slate-100 bg-slate-50')}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-bold text-slate-900">
                              {appt.appointmentDate} at {formatSlotLabel(appt.slotTime)} • Token #
                              {appt.tokenNumber ?? '-'}
                            </p>
                            <p className="text-xs text-slate-600">
                              {appt.chiefComplaint || 'General consultation'} • Est. wait:{' '}
                              {appt.estimatedWaitMins ?? 15} mins
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={'rounded-full px-3 py-1 text-xs font-bold ' + (appt.status === 'EMERGENCY_LEAVE' ? 'bg-red-100 text-red-800' : 'bg-teal-50 text-teal-700')}>
                              {appt.status === 'EMERGENCY_LEAVE' ? 'Emergency leave · action needed' : appt.status}
                            </span>
                            {isActiveAppointment(appt.status) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openReschedule(appt)}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  {appt.status === 'EMERGENCY_LEAVE' ? 'Reschedule Appointment' : 'Reschedule'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCancelAppointment(appt.id)}
                                  className="rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                                >
                                  {appt.status === 'EMERGENCY_LEAVE' ? 'Cancel Appointment' : 'Cancel'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {rescheduleTargetId === appt.id && (
                          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                            {appt.status === 'EMERGENCY_LEAVE' && rescheduleSlots.length > 0 &&
                              <p className="mb-2 text-sm font-semibold text-teal-800">Open slots · {rescheduleDate} · IST</p>}
                            <div className="flex flex-wrap items-center gap-3">
                              <input
                                type="date"
                                min={todayIso()}
                                value={rescheduleDate}
                                onChange={(e) => handleRescheduleDateChange(appt, e.target.value)}
                                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                              />
                              <select
                                value={rescheduleSlotTime}
                                onChange={(e) => setRescheduleSlotTime(e.target.value)}
                                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                              >
                                <option value="">Choose slot</option>
                                {rescheduleSlots.map((slot) => (
                                  <option key={slot} value={slot}>
                                    {formatSlotLabel(slot)}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={rescheduleBusy || !rescheduleSlotTime}
                                onClick={() => handleConfirmReschedule(appt.id)}
                                className="rounded-lg bg-[#123B70] px-3 py-1 text-xs font-bold text-white disabled:opacity-60"
                              >
                                {rescheduleBusy ? 'Saving...' : 'Save Slot'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setRescheduleTargetId(null)}
                                className="text-xs text-slate-500 hover:text-slate-700"
                              >
                                Close
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* Health Records & Diagnostic Reports */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Health Records
                  </h2>
                  {healthRecords.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No clinical records recorded yet.</p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {healthRecords.map((rec) => (
                        <div
                          key={rec.id}
                          className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm"
                        >
                          <p className="font-bold text-slate-900">{rec.diagnosis}</p>
                          <p className="mt-1 text-xs text-slate-600">
                            Code: {rec.recordCode} • Follow-up: {rec.followUpDate || 'None'}
                          </p>
                          {rec.clinicalNotes && (
                            <p className="mt-1 text-xs text-slate-700">{rec.clinicalNotes}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <h3 className="mt-6 font-['Plus_Jakarta_Sans'] text-base font-bold text-slate-900">
                    Diagnostic Reports
                  </h3>
                  {diagnosticReports.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No diagnostic reports available.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {diagnosticReports.map((rep) => (
                        <div
                          key={rep.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">{rep.testName}</p>
                            <p className="text-slate-600">
                              {rep.testCategory} • {rep.reportCode}
                            </p>
                          </div>
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-semibold text-slate-700">
                            {rep.reportStatus}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Consent & Notifications */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Data Sharing Consents
                  </h2>
                  {!beta && <form onSubmit={handleGrantConsent} className="mt-3 flex flex-wrap gap-2">
                    <select
                      value={consentForm.hospitalId}
                      onChange={(e) =>
                        setConsentForm((prev) => ({ ...prev, hospitalId: e.target.value }))
                      }
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="">Select hospital</option>
                      {hospitals.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={consentForm.consentScope}
                      onChange={(e) =>
                        setConsentForm((prev) => ({ ...prev, consentScope: e.target.value }))
                      }
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="FULL_HISTORY">Full History</option>
                      <option value="RECORDS_ONLY">Records Only</option>
                      <option value="DIAGNOSTICS_ONLY">Diagnostics Only</option>
                      <option value="EMERGENCY_ACCESS">Emergency Access</option>
                    </select>
                    <button
                      type="submit"
                      disabled={consentBusy || !data?.patient?.id}
                      className="rounded-xl bg-[#123B70] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                    >
                      {consentBusy ? 'Granting...' : 'Grant'}
                    </button>
                  </form>}

                  {consents.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No hospital consents granted.</p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {consents.map((consent) => (
                        <div
                          key={consent.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">{consent.consentScope}</p>
                            <p className="text-slate-600">
                              Hospital #{consent.hospitalId} • {consent.status}
                            </p>
                          </div>
                          {consent.status === 'GRANTED' && (
                            <button
                              type="button"
                              onClick={() => handleRevokeConsent(consent.id)}
                              className="rounded-lg bg-red-50 px-3 py-1 font-semibold text-red-700 hover:bg-red-100"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <h3 className="mt-6 font-['Plus_Jakarta_Sans'] text-base font-bold text-slate-900">
                    Notifications
                  </h3>
                  {notifications.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No notifications received.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {n.subject || n.notificationType}
                            </p>
                            <p className="mt-0.5 text-slate-600">{n.messageBody}</p>
                          </div>
                          {!n.readAt && (
                            <button
                              type="button"
                              onClick={() => handleMarkNotificationRead(n.id)}
                              className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Mark Read
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* Payment History */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Payment History
                  </h2>
                  {payments.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No payments recorded.</p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {p.paymentCategory} • {p.currency} {p.amount}
                            </p>
                            <p className="text-slate-600">Ref: {p.paymentReference}</p>
                          </div>
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-semibold text-slate-700">
                            {p.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* AI Triage History */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    AI Triage History
                  </h2>
                  {triageHistory.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      No preliminary triage assessments recorded.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {triageHistory.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                            <span className="font-bold text-slate-900">
                              {item.predictedUrgency} — {item.recommendedDepartment}
                            </span>
                            <span className="text-slate-500">{item.modelVersion}</span>
                          </div>
                          <p className="mt-1 text-slate-700">{item.symptomsInput}</p>
                          <p className="mt-1 text-[11px] text-amber-800">
                            {item.guidanceDisclaimer}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default PatientDashboard
