import { beta } from '../../beta/config'
import { accounts } from '../../account/policy'
import { todayIST } from '../../account/doctor'
import { LabReviews } from '../../account/LabOrders'
import { Consultation, Amendment } from '../../account/Consultation'
import { PrescriptionChanges } from '../../account/Prescriptions'
import { visitPath } from '../../account/medical'
import EmergencyLeave from '../../account/EmergencyLeave'
import { CalendarDays, Clock3, Stethoscope, Wifi } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import Footer from '../../components/Footer'
import Navbar from '../../components/Navbar'
import { useAuth } from '../../context/useAuth'
import { apiRequest } from '../../services/apiClient'
import { dashboard, onRefresh } from '../../services/live'
import {
  createHealthRecord,
  getAuthorizedPatientDetails,
  loadDoctorDashboardData,
  markNotificationRead,
  orderDiagnosticReport,
  updateAppointmentStatus,
} from '../../services/dashboardService'

const todayIso = accounts && !beta ? todayIST : () => new Date().toISOString().split('T')[0]

function DoctorDashboard() {
  const application = useOutletContext()
  const { user, liveEnabled } = useAuth()
  const localClinic = accounts && !beta && user?.role === 'DOCTOR'

  const [tab, setTab] = useState('checkup')
  const [selectedDate, setSelectedDate] = useState(todayIso())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncFailed, setSyncFailed] = useState(false)
  const [actionMessage, setActionMessage] = useState('')

  // Active patient assigned automatically by reception via WebSocket
  const [assignedVisitId, setAssignedVisitId] = useState(null)

  // Non-local / LAB_STAFF legacy fallback states
  const [selectedAppointment, setSelectedAppointment] = useState(null)
  const [patientDetails, setPatientDetails] = useState(null)
  const [patientLoading, setPatientLoading] = useState(false)
  const [recordForm, setRecordForm] = useState({
    diagnosis: '',
    symptomsSummary: '',
    clinicalNotes: '',
    followUpDate: '',
    isConfidential: false,
  })
  const [savingRecord, setSavingRecord] = useState(false)

  const [reportForm, setReportForm] = useState({
    testName: '',
    testCategory: 'PATHOLOGY',
    sourceType: 'MANUAL_UPLOAD',
  })
  const [orderingReport, setOrderingReport] = useState(false)

  const refreshQueue = useCallback(async (dateValue = selectedDate) => {
    if (!user?.id) return
    const payload = await loadDoctorDashboardData(user.id, dateValue)
    setData(payload)
  }, [user, selectedDate])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    loadDoctorDashboardData(user.id, todayIso())
      .then((payload) => {
        if (!active) return
        setData(payload)
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load doctor dashboard')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [user?.id])

  const doctor = data?.doctor
  const seqRef = useRef(0)

  const syncClinicState = useCallback(async () => {
    if (!localClinic || !liveEnabled || !doctor?.id) return
    const seq = ++seqRef.current
    try {
      const [current, queue, alerts] = await Promise.all([
        apiRequest('/v1/consultations/current'),
        apiRequest(`/v1/appointments/queue?hospitalId=${doctor.hospitalId}&doctorId=${doctor.id}&date=${todayIso()}&activeOnly=false`),
        apiRequest('/v1/notifications/user/'+user.id+'?size=10').catch(()=>null),
      ])
      if (seq !== seqRef.current) return
      setSyncFailed(false)
      setData((prev) => (prev ? { ...prev, queue, notifications:alerts?.content ?? prev.notifications } : prev))

      if (current?.active && current.appointmentId) {
        if (current.status === 'CALLED') {
          await apiRequest(visitPath + current.appointmentId + '/start', { method: 'POST' })
        }
        if (seq === seqRef.current) {
          setAssignedVisitId(current.appointmentId)
          setTab('checkup')
        }
      } else {
        setAssignedVisitId(null)
      }
    } catch (e) {
      if (seq !== seqRef.current) return
      setSyncFailed(true)
      if (e.message && e.status === 400) {
        setError(e.message)
      }
    }
  }, [localClinic, liveEnabled, doctor, user.id])

  useEffect(() => {
    if (!localClinic || !liveEnabled || !doctor?.id) return
    let retry
    const run = async () => {
      clearTimeout(retry)
      await syncClinicState()
      if (seqRef.current > 0) {
        retry = setTimeout(syncClinicState, 20000)
      }
    }
    run()
    const stop = onRefresh(dashboard, syncClinicState)
    return () => {
      clearTimeout(retry)
      stop()
    }
  }, [localClinic, liveEnabled, doctor, syncClinicState])

  // Non-local fallback polling (only when !localClinic)
  useEffect(() => {
    if (localClinic || !liveEnabled || !doctor?.id) return
    let seq = 0
    let retry
    const load = async () => {
      clearTimeout(retry)
      const read = ++seq
      try {
        const queue = await apiRequest(
          `/v1/appointments/queue?hospitalId=${doctor.hospitalId}&doctorId=${doctor.id}&date=${selectedDate}&activeOnly=false`
        )
        if (read !== seq) return
        setSyncFailed(false)
        setData((prev) => ({ ...prev, queue }))
      } catch {
        if (read !== seq) return
        setSyncFailed(true)
        retry = setTimeout(load, 20000)
      }
    }
    load()
    const stop = onRefresh(dashboard, load)
    return () => { seq++; clearTimeout(retry); stop() }
  }, [localClinic, liveEnabled, doctor?.id, doctor?.hospitalId, selectedDate])

  const handleOrderDiagnostic = async (e) => {
    e.preventDefault()
    const targetAppt = localClinic
      ? (data?.queue || []).find((a) => a.id === assignedVisitId)
      : selectedAppointment
    if (!targetAppt || !data?.doctor?.id) return
    if (!reportForm.testName.trim()) {
      setError('Test name is required to order a diagnostic report.')
      return
    }
    setOrderingReport(true)
    setError('')
    setActionMessage('')
    try {
      const codeSuffix = String(Date.now()).slice(-6)
      await orderDiagnosticReport({
        patientId: targetAppt.patientId,
        hospitalId: targetAppt.hospitalId || data.doctor.hospitalId,
        orderedByDoctorId: data.doctor.id,
        appointmentId: targetAppt.id,
        reportCode: `DR-${targetAppt.id}-${codeSuffix}`,
        testName: reportForm.testName.trim(),
        testCategory: reportForm.testCategory,
        sourceType: reportForm.sourceType,
      })
      await refreshQueue()
      setReportForm((prev) => ({ ...prev, testName: '' }))
      setActionMessage('Diagnostic test ordered.')
    } catch (err) {
      setError(err.message || 'Failed to order diagnostic test')
    } finally {
      setOrderingReport(false)
    }
  }

  const handleMarkNotificationRead = async (notificationId) => {
    setError('')
    try {
      await markNotificationRead(notificationId)
      await refreshQueue()
    } catch (err) {
      setError(err.message || 'Could not mark notification read')
    }
  }

  // Legacy handlers only used when !localClinic (e.g. LAB_STAFF or non-local)
  const handleStatusChange = async (appointmentId, status) => {
    setError('')
    setActionMessage('')
    try {
      await updateAppointmentStatus(appointmentId, status)
      await refreshQueue()
      setActionMessage(`Appointment #${appointmentId} updated to ${status}.`)
    } catch (err) {
      setError(err.message || 'Could not update appointment status')
    }
  }

  const handleOpenConsult = async (appt) => {
    setSelectedAppointment(appt)
    setPatientDetails(null)
    setPatientLoading(true)
    setError('')
    try {
      const profile = await getAuthorizedPatientDetails(appt.patientId)
      setPatientDetails(profile)
      setRecordForm((prev) => ({ ...prev, symptomsSummary: appt.chiefComplaint || '' }))
    } catch (err) {
      setError(err.message || 'Not authorized to inspect patient summary')
    } finally {
      setPatientLoading(false)
    }
  }

  const handleSaveHealthRecord = async (e) => {
    e.preventDefault()
    if (!selectedAppointment || !data?.doctor?.id) return
    if (!recordForm.diagnosis.trim()) {
      setError('Diagnosis note is required to save a clinical record.')
      return
    }
    setSavingRecord(true)
    setError('')
    try {
      const codeSuffix = String(Date.now()).slice(-6)
      await createHealthRecord({
        patientId: selectedAppointment.patientId,
        doctorId: data.doctor.id,
        hospitalId: selectedAppointment.hospitalId || data.doctor.hospitalId,
        appointmentId: selectedAppointment.id,
        recordCode: `HR-${selectedAppointment.id}-${codeSuffix}`,
        diagnosis: recordForm.diagnosis.trim(),
        symptomsSummary: recordForm.symptomsSummary.trim() || undefined,
        clinicalNotes: recordForm.clinicalNotes.trim() || undefined,
        followUpDate: recordForm.followUpDate || undefined,
        isConfidential: recordForm.isConfidential,
      })
      setRecordForm({
        diagnosis: '',
        symptomsSummary: selectedAppointment.chiefComplaint || '',
        clinicalNotes: '',
        followUpDate: '',
        isConfidential: false,
      })
      setActionMessage('Clinical health record saved.')
    } catch (err) {
      setError(err.message || 'Failed to save clinical health record')
    } finally {
      setSavingRecord(false)
    }
  }

  const diagnosticForm = (
    <form onSubmit={handleOrderDiagnostic} className="space-y-3">
      <h4 className="text-sm font-bold text-slate-900">Order Diagnostic Test</h4>
      <div>
        <label className="block text-xs font-semibold text-slate-600">Test Name</label>
        <input
          type="text"
          value={reportForm.testName}
          onChange={(e) => setReportForm((prev) => ({ ...prev, testName: e.target.value }))}
          placeholder="e.g., Complete Blood Count (CBC)"
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Category</label>
          <select
            value={reportForm.testCategory}
            onChange={(e) => setReportForm((prev) => ({ ...prev, testCategory: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="PATHOLOGY">Pathology</option>
            <option value="RADIOLOGY">Radiology</option>
            <option value="CARDIOLOGY">Cardiology</option>
            <option value="MICROBIOLOGY">Microbiology</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Source Type</label>
          <select
            value={reportForm.sourceType}
            onChange={(e) => setReportForm((prev) => ({ ...prev, sourceType: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="MANUAL_UPLOAD">In-House / Manual</option>
            <option value="API_INTEGRATION">External Lab API</option>
          </select>
        </div>
      </div>
      <button
        type="submit"
        disabled={orderingReport}
        className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
      >
        {orderingReport ? 'Ordering...' : 'Order Diagnostic Test'}
      </button>
    </form>
  )

  const queue = data?.queue || []
  const completedToday = queue.filter((a) =>
    ['COMPLETED', 'CONSULTATION_COMPLETED', 'VISIT_COMPLETED'].includes(a.status)
  )
  const reports = data?.reports || []
  const notifications = data?.notifications || []

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFC]">
      <Navbar />

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#123B70] to-[#0D9488] p-6 text-white shadow-md sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
                    Doctor Checkup Room
                  </span>
                  {localClinic && liveEnabled && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-teal-50">
                      <Wifi size={12} /> Live Reception Sync
                    </span>
                  )}
                </div>
                <h1 className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold sm:text-3xl">
                  {data?.doctor?.fullName || user?.email}
                </h1>
                <p className="mt-1 text-sm text-teal-100">
                  {data?.doctor?.specialization || 'Doctor Profile'} · {data?.doctor?.department || 'OPD'}
                </p>
              </div>

              {localClinic && (
                <div className="flex flex-wrap gap-2 rounded-2xl bg-white/10 p-1.5" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'checkup'}
                    onClick={() => setTab('checkup')}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                      tab === 'checkup' ? 'bg-white text-[#123B70] shadow-xs' : 'text-white hover:bg-white/15'
                    }`}
                  >
                    Patient Checkup
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'settings'}
                    onClick={() => setTab('settings')}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                      tab === 'settings' ? 'bg-white text-[#123B70] shadow-xs' : 'text-white hover:bg-white/15'
                    }`}
                  >
                    Schedule &amp; Settings
                  </button>
                </div>
              )}
            </div>
          </div>

          {application}

          {syncFailed && (
            <p role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
              Live updates delayed. Reconnecting automatically.
            </p>
          )}
          {error && (
            <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {error}
            </div>
          )}
          {actionMessage && (
            <div role="status" className="mt-5 rounded-2xl border border-teal-200 bg-teal-50 px-5 py-4 text-sm font-semibold text-teal-900">
              {actionMessage}
            </div>
          )}

          {localClinic && doctor?.id && <LabReviews key={doctor.id}/>}
          {loading ? (
            <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
              Preparing your checkup room...
            </div>
          ) : localClinic ? (
            tab === 'checkup' ? (
              <div className="mt-6 space-y-6">
                {assignedVisitId ? (
                  <Consultation
                    key={assignedVisitId}
                    id={assignedVisitId}
                    onComplete={() => {
                      setActionMessage('Consultation completed. Clinical records finalized and reception notified.')
                      setAssignedVisitId(null)
                      syncClinicState()
                      window.scrollTo({ top: 0 })
                    }}
                  >
                  </Consultation>
                ) : (
                  <section
                    aria-live="polite"
                    className="rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs"
                  >
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                      <Clock3 size={28} />
                    </div>
                    <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#123B70]">
                      Waiting for Next Patient
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                      No patient is currently assigned to your room. When reception calls the next patient, their clinical details and consultation workspace will appear here automatically.
                    </p>
                    <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-700">
                      <Stethoscope size={14} className="text-teal-700" />
                      Completed consultations today: {completedToday.length}
                    </p>
                  </section>
                )}
              </div>
            ) : (
              <div className="mt-6 space-y-6">
                <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div>
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#123B70]">
                      <CalendarDays size={18} className="mr-2 inline text-teal-700" />
                      Professional Profile &amp; Availability Calendar
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Manage weekly clinic hours, consultation fee, and professional profile separately from checkups.
                    </p>
                  </div>
                  <Link
                    to="/profile"
                    className="inline-flex rounded-xl bg-[#123B70] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0f2e57]"
                  >
                    Profile &amp; Availability
                  </Link>
                </section>

                {data?.doctor && <EmergencyLeave key={user.id} refreshQueue={syncClinicState} />}

                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#123B70]">
                    Completed Consultations Today ({completedToday.length})
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Append clinical amendments or revise finalized prescriptions for today’s completed visits.
                  </p>
                  {completedToday.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">No completed consultations recorded today yet.</p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {completedToday.map((appt) => (
                        <div
                          key={appt.id}
                          className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold text-[#123B70]">
                              {appt.queueToken || `Token #${appt.tokenNumber ?? '-'}`} · Patient #{appt.patientId} ·{' '}
                              {appt.slotTime ? String(appt.slotTime).slice(0, 5) : 'Walk-in'}
                            </p>
                            <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                              {appt.status.replaceAll('_', ' ')}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-4">
                            <Amendment visit={appt} />
                            <PrescriptionChanges id={appt.id} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <div className="grid gap-6 lg:grid-cols-2">
                  <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      Earlier Diagnostic Orders ({reports.length})
                    </h2>
                    {reports.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No earlier diagnostic orders. Open authorized history during a consultation to review current reports.</p>
                    ) : (
                      <div className="mt-4 space-y-2">
                        {reports.map((rep) => (
                          <div
                            key={rep.id}
                            className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                          >
                            <div>
                              <p className="font-bold text-slate-900">{rep.testName}</p>
                              <p className="text-slate-600">
                                Patient #{rep.patientId} · {rep.reportCode}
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

                  <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      Clinical Notifications ({notifications.length})
                    </h2>
                    {notifications.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No notifications yet.</p>
                    ) : (
                      <div className="mt-4 space-y-2">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                          >
                            <div>
                              <p className="font-bold text-slate-900">{n.subject || n.notificationType}</p>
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
              </div>
            )
          ) : (
            /* Fallback view for LAB_STAFF or non-local legacy mode */
            <div className="mt-8 space-y-6">
              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      OPD Consultation Queue
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-slate-600">Date</label>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedAppointment(null)
                        setSelectedDate(e.target.value)
                        refreshQueue(e.target.value).catch((err) => setError(err.message))
                      }}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
                {queue.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">No appointments for {selectedDate}.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {queue.map((appt) => (
                      <div key={appt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm">
                        <div>
                          <p className="font-bold text-slate-900">
                            Token #{appt.tokenNumber ?? '-'} · Patient #{appt.patientId}
                          </p>
                          <p className="text-xs text-slate-600">{appt.chiefComplaint || 'General consultation'} ({appt.status})</p>
                        </div>
                        {['BOOKED', 'WAITING', 'IN_CONSULTATION'].includes(appt.status) && (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => handleOpenConsult(appt)} className="rounded-xl border border-[#123B70] bg-white px-3 py-1.5 text-xs font-bold text-[#123B70]">
                              Consult Patient
                            </button>
                            <button type="button" onClick={() => handleStatusChange(appt.id, 'COMPLETED')} className="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white">
                              Complete
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {selectedAppointment && (
                <section className="rounded-3xl border border-teal-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      Patient #{selectedAppointment.patientId}
                    </h2>
                    <button type="button" onClick={() => setSelectedAppointment(null)} className="text-xs font-semibold text-slate-500">
                      Close
                    </button>
                  </div>
                  {patientLoading ? (
                    <p className="mt-3 text-xs text-slate-500">Loading patient summary...</p>
                  ) : patientDetails && (
                    <div className="mt-3 grid gap-3 rounded-2xl bg-slate-50 p-4 text-xs sm:grid-cols-4">
                      <div><span className="font-semibold text-slate-500">Name</span><p className="font-bold">{patientDetails.fullName}</p></div>
                      <div><span className="font-semibold text-slate-500">Health ID</span><p className="font-bold">{patientDetails.madeasiHealthId}</p></div>
                      <div><span className="font-semibold text-slate-500">Allergies</span><p>{patientDetails.allergiesSummary || 'None'}</p></div>
                      <div><span className="font-semibold text-slate-500">Conditions</span><p>{patientDetails.chronicConditions || 'None'}</p></div>
                    </div>
                  )}
                  {!beta && (
                    <div className="mt-6 grid gap-6 lg:grid-cols-2">
                      <form onSubmit={handleSaveHealthRecord} className="space-y-3">
                        <input
                          type="text"
                          value={recordForm.diagnosis}
                          onChange={(e) => setRecordForm((p) => ({ ...p, diagnosis: e.target.value }))}
                          placeholder="Diagnosis"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                        <textarea
                          rows={2}
                          value={recordForm.clinicalNotes}
                          onChange={(e) => setRecordForm((p) => ({ ...p, clinicalNotes: e.target.value }))}
                          placeholder="Clinical notes..."
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                        <button type="submit" disabled={savingRecord} className="rounded-xl bg-[#123B70] px-4 py-2 text-xs font-bold text-white">
                          {savingRecord ? 'Saving...' : 'Save Record'}
                        </button>
                      </form>
                      {diagnosticForm}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default DoctorDashboard
