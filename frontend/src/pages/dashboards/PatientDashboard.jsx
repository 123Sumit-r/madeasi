import { useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../services/apiClient'
import QueueCard from '../../account/QueueCard'
import { queueForVisit, noticeKind, noticeText, instruction } from '../../account/queue'
import { calendarTopic, dashboard, onRefresh } from '../../services/live'
import LegacyBooking from '../../beta/LegacyBooking'
import HospitalFinder from '../../account/HospitalFinder'
import { CalendarDays, Stethoscope, CircleCheck, Bell, Clock3, AlertTriangle, CircleAlert } from 'lucide-react'
import { consultationLabel } from '../../account/discovery'
import { useAutoRefresh, useEmergencyUpdates } from '../../account/usePatientCalendar'
import { todayIST, primary, secondary } from '../../account/doctor'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Footer from '../../components/Footer'
import Navbar from '../../components/Navbar'
import { useAuth } from '../../context/useAuth'
import {
  assessSymptomsTriage,
  cancelAppointment,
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
import MyHealthRecords, { FollowUpList } from '../../account/MyHealthRecords'
import FamilyMembers from '../../account/FamilyMembers'
import { setFollowUpTarget } from '../../account/reception'

const localCalendar = accounts && !beta
const alertStyles={
  success:[CircleCheck,'border-green-200 bg-green-50 text-green-900'],
  soon:[Clock3,'border-yellow-300 bg-yellow-50 text-yellow-950'],
  urgent:[CircleAlert,'border-red-200 bg-red-50 text-red-900'],
  action:[AlertTriangle,'border-orange-200 bg-orange-50 text-orange-950'],
  info:[Bell,'border-blue-200 bg-blue-50 text-blue-900'],
}
const todayIso = localCalendar ? todayIST : () => new Date().toISOString().split('T')[0]

const formatSlotLabel = (slot) => (slot ? String(slot).slice(0, 5) : 'Walk-in')

const isActiveAppointment = status => ['CONFIRMED', 'BOOKED', 'WAITING', 'EMERGENCY_LEAVE'].includes(status)
const mergeById = (first, rest) => {
  const ids = new Set(first.map(item => item.id))
  return [...first, ...rest.filter(item => !ids.has(item.id))]
}

function PatientDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMessage, setActionMessage] = useState(state?.booked && !state.confirmation ? 'Appointment successfully booked. See My Appointments below.' : '')
  const [hospitals,setHospitals] = useState([])
  const [suggestionsError,setSuggestionsError] = useState(false)
  const [attempt,retry] = useState(0)
  const [historyPage,setHistoryPage] = useState(0)
  const [recordsTabReq, setRecordsTabReq] = useState(null)
  const medical=useAutoRefresh(localCalendar && data?.patient?.id && '/v1/consultations/mine',data?.patient?.id,dashboard)
  const { value:updates,refresh:refreshUpdates,error:updatesError,receivedAt,connection } =
    useEmergencyUpdates(localCalendar && data?.patient?.id, historyPage)
  const moveRead = useRef(0)
  // Reschedule workflow state
  const [rescheduleTargetId, setRescheduleTargetId] = useState(null)
  const [rescheduleDate, setRescheduleDate] = useState(todayIso())
  const [rescheduleSlots, setRescheduleSlots] = useState([])
  const [rescheduleSlotTime, setRescheduleSlotTime] = useState('')
  const [rescheduleBusy, setRescheduleBusy] = useState(false)
  const [cancelling,setCancelling]=useState(null)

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
    const payload = await loadPatientDashboardData(user.id, localCalendar ? data.patient : undefined)
    setData(payload)
    if (localCalendar) refreshUpdates()
  }

  useEffect(() => {
    if (!user?.id) return
    let active = true
    let retryTimer
    const load = async () => {
      try {
        let patient
        if (localCalendar) {
          patient = await apiRequest('/v1/patients/user/' + user.id)
          if (!active) return
          setData(prev => ({...prev,patient}))
        }
        const payload = await loadPatientDashboardData(user.id, patient)
        if (active) {
          setData(payload)
          setError('')
        }
      } catch (err) {
        if (!active) return
        const unavailable = !err.status || err.status >= 500
        setError(unavailable ? 'Dashboard temporarily unavailable. Retrying automatically.' : err.message)
        if (unavailable) retryTimer = setTimeout(load, 20000)
      } finally { if (active) setLoading(false) }
    }
    const initial = setTimeout(() => {
      load()
      const list = localCalendar ? apiRequest('/v1/search/options').then(value => value.hospitals) : searchHospitals('')
      list.then(rows => {
        if (!active) return
        setHospitals(rows)
        setSuggestionsError(false)
        if (!localCalendar && rows.length) setConsentForm(prev => ({...prev,hospitalId:prev.hospitalId || String(rows[0].id)}))
      }).catch(() => { if (active) setSuggestionsError(true) })
    }, 0)
    return () => { active=false; clearTimeout(initial); clearTimeout(retryTimer) }
  }, [user?.id,attempt])

  const handleCancelAppointment = async (appt) => {
    if (cancelling || rescheduleBusy) return
    const appointmentId=appt.id
    const patient=updates?.meta?.[appointmentId]?.patientName
    if (!window.confirm('Cancel appointment #'+appointmentId+(patient?' for '+patient:'')+
      ' on '+appt.appointmentDate+' at '+formatSlotLabel(appt.slotTime)+' IST? This releases the slot.')) return
    setCancelling(appointmentId)
    setError('')
    setActionMessage('')
    try {
      await cancelAppointment(appointmentId)
      if(rescheduleTargetId===appointmentId) setRescheduleTargetId(null)
      if (localCalendar) refreshUpdates()
      else await refreshDashboard()
      setActionMessage('Appointment cancelled and slot released.')
    } catch (err) {
      setError(err.message || 'Could not cancel appointment')
    } finally {
      setCancelling(null)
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
    if (rescheduleBusy || cancelling) return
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
      if (localCalendar) refreshUpdates()
      else await refreshDashboard()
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
  const moving = appointments.find(a => a.id === rescheduleTargetId)
  const moveHospital = moving?.hospitalId
  const moveDoctor = moving?.doctorId
  useEffect(() => {
    if (!localCalendar || !moveHospital || !rescheduleDate) return
    let active = true
    const stop = onRefresh(calendarTopic(moveHospital), async () => {
      const read = ++moveRead.current
      try {
        const free = await getAvailableSlots(moveHospital, moveDoctor, rescheduleDate)
        if (active && read === moveRead.current) {
          setRescheduleSlots(free)
          setRescheduleSlotTime(time => free.includes(time) ? time : '')
        }
      } catch (err) {
        if (active && read === moveRead.current) setError(err.message)
      }
    })
    return () => { active = false; stop() }
  }, [moveHospital, moveDoctor, rescheduleDate])
  const affected = appointments.filter(a => a.status === 'EMERGENCY_LEAVE')
  const healthRecords = data?.healthRecords || []
  const diagnosticReports = data?.diagnosticReports || []
  const payments = data?.payments || []
  const triageHistory = data?.triageHistory || []
  const consents = data?.consents || []
  const notifications = mergeById(updates?.notices || [], data?.notifications || [])
    .sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))

  const upcoming = updates?.upcoming || []
  const confirmed=upcoming.find(a=>a.id===state?.confirmation?.id && a.status==='CONFIRMED' &&
    a.appointmentDate===state.confirmation.date && a.slotTime?.slice(0,5)===state.confirmation.slot)
  const activeAppointmentsCount = localCalendar ? upcoming.length : appointments.filter(a => isActiveAppointment(a.status)).length
  const unreadNotificationsCount = updates?.unread ?? notifications.filter(n => !n.readAt).length

  function appointmentCard(appt, history=false) {
    const info = updates?.providers?.[appt.doctorId]
    const meta = updates?.meta?.[appt.id]
    const affectedVisit = appt.status === 'EMERGENCY_LEAVE'
    const position = !history && queueForVisit(updates,appt)
    return <article key={appt.id} id={'visit-' + appt.id}
      className={'scroll-mt-24 min-w-0 rounded-2xl border bg-white p-3 sm:p-4 text-sm shadow-sm wrap-anywhere ' +
        (affectedVisit ? 'border-red-200 bg-red-50' : 'border-slate-200')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[#123B70]">{info?.doctor || 'Appointment #' + appt.id}</h3>
          {info && <p className="mt-1 text-slate-600">{info.specialization} · {info.hospital}</p>}
          {meta && <p className="mt-1 font-semibold text-slate-700">
            Patient: <span className="text-[#123B70]">{meta.patientName}</span>
            {meta.isFamilyBooking && <span className="ml-1.5 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-[#123B70]">
              {meta.relationship || 'Family'}
            </span>}
          </p>}
        </div>
        <span className={'rounded-full px-3 py-1 text-xs font-bold ' + (affectedVisit ? 'bg-red-100 text-red-800' : 'bg-teal-50 text-teal-800')}>
          {affectedVisit ? 'Emergency leave · action needed' : appt.status.replaceAll('_',' ')}
        </span>
      </div>
      <p className="mt-1 font-medium text-slate-700">
        {localCalendar && info && 'Appointment #'+appt.id+' · '}
        {position ? position.state==='SCHEDULED'?appt.appointmentDate:'Today' : appt.appointmentDate+' · '+formatSlotLabel(appt.slotTime)+' IST'}
        {appt.appointmentType && ' · ' + consultationLabel(appt.appointmentType)}
      </p>
      {position && <QueueCard view={position} visit={appt} arrivalBuffer={info?.arrivalBuffer}
        refresh={refreshUpdates} stale={!!updatesError} receivedAt={receivedAt} connection={connection}/>}
      {localCalendar && history && ['VISIT_COMPLETED','CONSULTATION_COMPLETED','COMPLETED'].includes(appt.status) &&
        <a href="#my-health-records" className="mt-2 block font-semibold text-teal-800 underline">{instruction({state:'COMPLETED'})}</a>}
      {!history && !position && appt.queueToken && !affectedVisit && <p className="mt-2 text-teal-800">Virtual token {appt.queueToken} · Updating queue…</p>}
      {!position && appt.status === 'IN_CONSULTATION' && <p className="font-bold text-teal-800">Your turn · In consultation</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!history && (!appt.checkedInAt || affectedVisit) && isActiveAppointment(appt.status) && <>
          <button disabled={!!cancelling || rescheduleBusy} className={secondary + ' min-h-11'} onClick={()=>openReschedule(appt)}>
            {affectedVisit ? 'Reschedule Appointment' : 'Reschedule'}
          </button>
          <button className="rounded-xl border border-red-200 bg-white px-3 py-2 min-h-11 font-bold text-red-700"
            disabled={!!cancelling || rescheduleBusy}
            onClick={()=>handleCancelAppointment(appt)}>{cancelling===appt.id?'Cancelling…':affectedVisit ? 'Cancel Appointment' : 'Cancel'}</button>
        </>}
        <details className="open:w-full">
          <summary className="min-h-11 cursor-pointer rounded-lg px-2 py-3 font-bold text-teal-800">View appointment</summary>
          {!position && <p>{appt.queueToken ?? (appt.tokenNumber ? 'Token #'+appt.tokenNumber : 'Token assigned at reception')}</p>}
          {meta?.patientHealthId && <p>Health ID {meta.patientHealthId}</p>}
          {meta?.isFamilyBooking && meta.bookerName && <p>Booked by {meta.bookerName} · {meta.identityVerified ? 'Verified patient' : 'Identity verification at reception'}</p>}
          <p>{appt.chiefComplaint || 'General consultation'}</p>
          {!position && appt.estimatedWaitMins != null && <p>Estimated wait · {appt.estimatedWaitMins} min</p>}
          {info && !history && !appt.checkedInAt && <p className="mt-1 text-slate-600">
            Late arrival · {info.grace == null ? 'Reception review' : info.grace+' min grace'+(info.allowLate?'':' then reschedule')}
            {' · '}No-show · {info.cutoff == null ? 'Reception review' : 'Review after '+info.cutoff+' min'}
          </p>}
        </details>
        {info && <details className="open:w-full">
          <summary className="min-h-11 cursor-pointer rounded-lg px-2 py-3 font-bold text-teal-800">Hospital details</summary>
          <strong>{info.hospital}</strong>
          <p>{info.address || 'Address unavailable'}</p>
          {info.phone ? <a href={'tel:'+info.phone.replace(/[^+0-9]/g,'')} className="inline-block py-3 font-semibold text-teal-800 underline">{info.phone}</a> : 'Phone unavailable'}
        </details>}
      </div>
      {!history && (!appt.checkedInAt || affectedVisit) && isActiveAppointment(appt.status) && rescheduleTargetId === appt.id && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
          {appt.status === 'EMERGENCY_LEAVE' && rescheduleSlots.length > 0 &&
            <p className="mb-2 text-sm font-semibold text-teal-800">Open slots · {rescheduleDate} · IST</p>}
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="date" aria-label="Reschedule date"
              min={todayIso()}
              value={rescheduleDate}
              onChange={(e) => handleRescheduleDateChange(appt, e.target.value)}
              className="min-h-11 max-w-full rounded-lg border border-slate-300 px-2.5 text-base"
            />
            <select aria-label="Reschedule time"
              value={rescheduleSlotTime}
              onChange={(e) => setRescheduleSlotTime(e.target.value)}
              className="min-h-11 max-w-full rounded-lg border border-slate-300 px-2.5 text-base"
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
              disabled={!!cancelling || rescheduleBusy || !rescheduleSlotTime}
              onClick={() => handleConfirmReschedule(appt.id)}
              className={primary+' min-h-11'}
            >
              {rescheduleBusy ? 'Saving...' : 'Save Slot'}
            </button>
            <button
              type="button"
              onClick={() => setRescheduleTargetId(null)}
              className={secondary+' min-h-11'}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </article>
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFC]">
      <Navbar />

      <main className="flex-1 py-5">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#123B70] to-[#0D9488] p-4 text-white shadow-sm sm:px-6">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="wrap-anywhere text-xl font-extrabold sm:text-2xl">{data?.patient?.fullName || user?.email}</h1>
              {accounts && <EmailBadge user={user}/>}
            </div>
            <p className="mt-1 text-sm text-teal-100">
              MADEASI Health ID: {data?.patient?.madeasiHealthId || (loading ? 'Loading…' : 'Unavailable')}
            </p>
            {beta && <div className="mt-4"><FeedbackLink light /></div>}
            {localCalendar && <div className="mt-3 flex flex-wrap gap-2 text-sm font-bold">
              <Link to="/profile" className="rounded-xl bg-white px-3 py-2 text-[#123B70] hover:bg-teal-50">Manage profile</Link>
              <a href="#my-family" className="rounded-xl border border-white/70 px-3 py-2">My Family Members</a>
              <a href="#my-appointments" className="rounded-xl border border-white/70 px-3 py-2">My Appointments</a>
              <a href="#my-health-records" className="rounded-xl border border-white/70 px-3 py-2">My Health Records</a>
              <a href="#my-alerts" className="rounded-xl border border-white/70 px-3 py-2">Notifications ({unreadNotificationsCount})</a>
              <Link to="/search" className="rounded-xl bg-teal-50 px-3 py-2 text-[#123B70] hover:bg-white">Find Doctors &amp; Hospitals</Link>
            </div>}
          </div>

          {localCalendar && confirmed && (
            <section role="status" className="mt-5 rounded-3xl border border-teal-300 bg-teal-50 p-5 text-slate-800 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-[#123B70]">
                  Appointment Confirmed · #{state.confirmation.id}
                </h2>
                <a className="rounded-xl bg-teal-700 px-3 py-3 text-sm font-bold text-white" href={'#visit-'+confirmed.id}>
                  Track token {confirmed.queueToken}
                </a>
              </div>
              <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                <p><strong>Patient:</strong> {state.confirmation.patientName}{state.confirmation.relationship ? ` (${state.confirmation.relationship})` : ''}</p>
                <p><strong>Booked by:</strong> {state.confirmation.bookerName}</p>
                {state.confirmation.healthId && <p><strong>Patient Health ID:</strong> {state.confirmation.healthId}</p>}
                <p><strong>Hospital:</strong> {state.confirmation.hospital}</p>
                <p><strong>Doctor:</strong> {state.confirmation.doctor}</p>
                <p><strong>Date &amp; Time:</strong> {state.confirmation.date} · {state.confirmation.slot} IST</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 text-xs text-slate-700">
                <p>
                  <strong>Arrival Instructions:</strong> Give reception appointment <strong>#{confirmed.id}</strong> and the registered mobile number. Reception will verify your arrival and activate your token.
                </p>
                <button
                  type="button"
                  className={secondary + ' text-xs shrink-0'}
                  onClick={() => {
                    const summary = `MADEASI Appointment #${state.confirmation.id} | Patient: ${state.confirmation.patientName} | ${state.confirmation.hospital} - ${state.confirmation.doctor} | ${state.confirmation.date} at ${state.confirmation.slot} IST. Present this Appointment ID at reception for check-in.`
                    navigator.clipboard?.writeText(summary).catch(() => {})
                    setActionMessage('Arrival instructions copied.')
                  }}
                >
                  Copy Arrival Instructions
                </button>
              </div>
            </section>
          )}

          {affected.length > 0 && <div role="alert" className="mt-5 rounded-2xl border border-red-300 bg-red-50 p-5 text-red-900">
            <h2 className="text-lg font-bold">Emergency leave · appointment affected</h2>
            <p className="mt-1 text-sm">Your doctor is unavailable. Your reservation is still held. Choose a new time or cancel below.</p>
            {affected.map(a => <a key={a.id} href={'#visit-' + a.id} className="mt-2 block text-sm font-bold underline">
              Review appointment · {a.appointmentDate} at {formatSlotLabel(a.slotTime)}
            </a>)}
          </div>}
          {updatesError && <p role="alert" className="mt-4 text-red-700">Could not refresh appointment updates. <button className="underline" onClick={refreshUpdates}>Retry</button></p>}
          {error && (
            <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {error} {localCalendar && <button className="font-bold underline" onClick={()=>retry(n=>n+1)}>Retry</button>}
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
              {localCalendar && <section id="my-appointments" aria-label="My Appointments" className="mt-5 scroll-mt-24">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#123B70]">
                    <CalendarDays className="text-teal-700" size={21}/>Upcoming Appointments
                  </h2>
                  {!updates ? <p role="status" className="mt-4 text-sm">{updatesError || !data?.patient ? 'Appointments unavailable.' : 'Loading appointments…'}</p>
                    : upcoming.length ? <div className={'mt-3 grid items-start gap-4 '+(upcoming.length>1?'lg:grid-cols-2':'')}>
                      {upcoming.map(appt => appointmentCard(appt))}
                    </div> : <div className="mt-5 rounded-2xl bg-slate-50 px-4 py-10 text-center">
                      <Stethoscope size={36} className="mx-auto text-teal-700"/>
                      <p className="mx-auto my-5 max-w-xs text-sm text-slate-600">No upcoming appointments. Find a doctor and book your next appointment.</p>
                      <Link className={primary + ' inline-block text-sm'} to="/search">Find Doctors &amp; Hospitals</Link>
                    </div>}
                </section>}
              {localCalendar && <HospitalFinder hospitals={hospitals} failed={suggestionsError}/>}
              <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Active Appointments
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-[#123B70]">
                    {localCalendar && !updates ? '—' : activeAppointmentsCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Health Records
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-teal-700">
                    {localCalendar ? medical.value?.records.length ?? '—' : data?.healthRecordCount ?? healthRecords.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Diagnostic Reports
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-slate-900">
                    {data?.diagnosticReportCount ?? diagnosticReports.length}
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

              <div className={'mt-5 grid items-start gap-5 '+(localCalendar?'':'lg:grid-cols-2')}>
                {!localCalendar && <LegacyBooking {...{data,refreshDashboard,setActionMessage,setError,hospitals,setHospitals,setConsentForm}}/>}
                {/* AI Preliminary Triage */}
                <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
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
                      </select> : <textarea aria-label="Symptoms Description"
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
                          aria-label="Age Group" value={triageForm.ageGroup}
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
                          aria-label="Duration (days)" value={triageForm.durationDays}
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
                          aria-label="Severity" value={triageForm.severitySelfRating}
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
              {localCalendar && (medical.value?.followUps || []).some((f) => ['WAITING_FOR_REPORT','OVERDUE', 'RECOMMENDED', 'BOOKED'].includes(f.status)) && (
                <section className="mt-5 rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#123B70]">Upcoming Follow-ups</h2>
                    <a
                      href="#my-health-records"
                      onClick={() => setRecordsTabReq({ key: 'followups', seq: Date.now() })}
                      className="text-xs font-bold text-teal-800 hover:underline"
                    >
                      Open in My Health Records →
                    </a>
                  </div>
                  <FollowUpList
                    compact
                    followUps={medical.value?.followUps || []}
                    onBook={(fu) => {
                      const targetDate = fu.recommended_date && fu.recommended_date >= todayIso() ? fu.recommended_date : todayIso()
                      const payload = {
                        followUpId: fu.id, previous: fu.original_appointment_id, reports: fu.report_refs,
                        patientId: fu.patient_id,
                        hospitalId: fu.hospital_id,
                        doctorId: fu.doctor_id,
                        recommendedDate: targetDate,
                        reason: fu.reason,
                        patientName: fu.patient_name,
                        isFamily: false,
                      }
                      setFollowUpTarget(payload)
                      navigate(`/search/hospitals/${fu.hospital_id}/doctors/${fu.doctor_id}`, {
                        state: { discovery: { book: true, date: targetDate, visit: 'FOLLOW_UP' }, followUp: payload },
                      })
                    }}
                  />
                </section>
              )}
              {localCalendar && <FamilyMembers onUpdate={refreshDashboard} />}
              <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-bold text-[#123B70]">{localCalendar ? 'Appointment History' : 'My Appointments'}</h2>
                <div className="mt-4 space-y-3">
                  {localCalendar ? !updates ? <p className="text-sm">{updatesError || !data?.patient ? 'History unavailable.' : 'Loading history…'}</p> :
                    updates.history.length ? updates.history.map(a => appointmentCard(a,true)) :
                      <p className="text-sm text-slate-600">No previous appointments.</p>
                    : appointments.map(a => appointmentCard(a))}
                  {localCalendar && (historyPage > 0 || updates?.historyPages > 1) && <div className="flex gap-3">
                    <button className={secondary} disabled={!historyPage} onClick={()=>setHistoryPage(historyPage-1)}>Previous</button>
                    <button className={secondary} disabled={!updates || historyPage+1 >= updates.historyPages} onClick={()=>setHistoryPage(historyPage+1)}>Next</button>
                  </div>}
                </div>
              </section>
              {localCalendar && <MyHealthRecords history={medical} requestedTab={recordsTabReq} />}
              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* Health Records & Diagnostic Reports */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  {!localCalendar && <>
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

                  </>}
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
                  {localCalendar && <a className="mt-3 block font-semibold text-teal-800" href="#my-health-records">Manage visit-specific access in My Health Records</a>}
                  {!beta && !localCalendar && <form onSubmit={handleGrantConsent} className="mt-3 flex flex-col flex-wrap gap-2 sm:flex-row">
                    <select
                      aria-label="Consent hospital" value={consentForm.hospitalId}
                      onChange={(e) =>
                        setConsentForm((prev) => ({ ...prev, hospitalId: e.target.value }))
                      }
                      className="min-w-0 max-w-full flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="">Select hospital</option>
                      {hospitals.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Consent scope" value={consentForm.consentScope}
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
                    <p className="mt-3 text-sm text-slate-500">No hospital-wide consents granted.</p>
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

                  <h3 id="my-alerts" className="scroll-mt-24 mt-6 font-['Plus_Jakarta_Sans'] text-base font-bold text-slate-900">
                    Notifications
                  </h3>
                  {notifications.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No notifications received.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {notifications.map(n=>{
                        const [Icon,style]=alertStyles[noticeKind(n)]
                        return <div key={n.id} className={'flex flex-wrap items-start gap-2 rounded-2xl border px-4 py-3 text-sm '+style}>
                          <Icon size={18} className="mt-0.5 shrink-0"/>
                          <div className="min-w-40 flex-1 wrap-anywhere">
                            <p className="font-bold">
                              {n.subject || n.notificationType}
                            </p>
                            {n.createdAt && <time dateTime={n.createdAt} className="text-xs text-slate-700">
                              {new Date(n.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})} IST
                            </time>}
                            <p className="mt-0.5 text-slate-700">{noticeText(n)}</p>
                            {localCalendar&&n.notificationType?.startsWith('RX_')&&
                              <a className="block py-2 font-bold text-teal-800" href="#my-health-records">Open My Health Records</a>}
                            {localCalendar&&n.notificationType?.startsWith('LAB_')&&
                              <a href="#my-health-records" className="block py-2 font-bold text-teal-800" onClick={()=>setRecordsTabReq({key:'labs',seq:Date.now()})}>Open Lab Reports</a>}
                            {localCalendar&&n.notificationType==='FOLLOW_UP_READY' && (medical.value?.followUps || [])
                              .filter(f=>f.original_appointment_id===n.appointmentId && ['RECOMMENDED','OVERDUE'].includes(f.status)).map(f=>
                              <button key={f.id} className={secondary} onClick={()=>navigate('/search/hospitals/'+f.hospital_id+'/doctors/'+f.doctor_id,{state:{followUp:{
                                followUpId:f.id,patientId:f.patient_id,patientName:f.patient_name,reason:f.reason,previous:f.original_appointment_id,
                                reports:f.report_refs,doctorId:f.doctor_id,hospitalId:f.hospital_id,recommendedDate:f.recommended_date || todayIso()}}})}>Book Follow-up</button>)}
                            {localCalendar&&n.notificationType?.startsWith('FOLLOW_UP_')&&
                              <a className="block py-2 font-bold text-teal-800" href="#my-health-records" onClick={()=>setRecordsTabReq({key:"followups",seq:Date.now()})}>View Follow-up Recommendation</a>}
                          </div>
                          {!n.readAt && (
                            <button
                              type="button"
                              onClick={() => handleMarkNotificationRead(n.id)}
                              className="min-h-11 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Mark Read
                            </button>
                          )}
                        </div>
                      })}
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
