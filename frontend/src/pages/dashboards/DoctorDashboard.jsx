import { beta } from '../../beta/config'
import { accounts } from '../../account/policy'
import { todayIST } from '../../account/doctor'
import { Consultation, Amendment } from '../../account/Consultation'
import { visitPath } from '../../account/medical'
import EmergencyLeave from '../../account/EmergencyLeave'
import { Link, useOutletContext } from 'react-router-dom'
import { useEffect, useState } from 'react'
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
  const localClinic=accounts && !beta && user?.role==='DOCTOR'
  const [starting,setStarting]=useState(false)
  const [paused, setPaused] = useState(false)
  const [savingQueue, setSavingQueue] = useState(false)
  const [selectedDate, setSelectedDate] = useState(todayIso())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncFailed, setSyncFailed] = useState(false)
  const [actionMessage, setActionMessage] = useState('')

  // Active patient consultation workspace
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

  const refreshQueue = async (dateValue = selectedDate) => {
    if (!user?.id) return
    const payload = await loadDoctorDashboardData(user.id, dateValue)
    setData(payload)
  }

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

    return () => {
      active = false
    }
  }, [user?.id])

  const handleDateChange = async (nextDate) => {
    if(localClinic && selectedAppointment && !window.confirm('Change date and close the workspace? Only saved changes will be kept.'))return
    setSelectedAppointment(null)
    setSelectedDate(nextDate)
    setError('')
    try {
      await refreshQueue(nextDate)
    } catch (err) {
      setError(err.message || 'Failed to load OPD queue for selected date')
    }
  }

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

  async function startVisit(appt){
    if(starting)return
    setStarting(true)
    setError('')
    setActionMessage('')
    try{
      await apiRequest(visitPath+appt.id+'/start',{method:'POST'})
      await refreshQueue()
      setSelectedAppointment(appt)
    }catch(e){setError(e.status===403?'A verified doctor and approved hospital association are required.':e.message)}
    finally{setStarting(false)}
  }

  const handleOpenConsult = async (appt) => {
    setSelectedAppointment(appt)
    setPatientDetails(null)
    setPatientLoading(true)
    setError('')
    try {
      const profile = await getAuthorizedPatientDetails(appt.patientId)
      setPatientDetails(profile)
      setRecordForm((prev) => ({
        ...prev,
        symptomsSummary: appt.chiefComplaint || '',
      }))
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
    setActionMessage('')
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

  const handleOrderDiagnostic = async (e) => {
    e.preventDefault()
    if (!selectedAppointment || !data?.doctor?.id) return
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
        patientId: selectedAppointment.patientId,
        hospitalId: selectedAppointment.hospitalId || data.doctor.hospitalId,
        orderedByDoctorId: data.doctor.id,
        appointmentId: selectedAppointment.id,
        reportCode: `DR-${selectedAppointment.id}-${codeSuffix}`,
        testName: reportForm.testName.trim(),
        testCategory: reportForm.testCategory,
        sourceType: reportForm.sourceType,
      })
      await refreshQueue()
      setReportForm((prev) => ({ ...prev, testName: '' }))
      setActionMessage('Diagnostic test ordered cleanly.')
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

  const diagnosticForm=(
                    <form onSubmit={handleOrderDiagnostic} className="space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">Order Diagnostic Test</h3>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Test Name
                        </label>
                        <input
                          type="text"
                          value={reportForm.testName}
                          onChange={(e) =>
                            setReportForm((prev) => ({ ...prev, testName: e.target.value }))
                          }
                          placeholder="e.g., Complete Blood Count (CBC)"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600">
                            Category
                          </label>
                          <select
                            value={reportForm.testCategory}
                            onChange={(e) =>
                              setReportForm((prev) => ({ ...prev, testCategory: e.target.value }))
                            }
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          >
                            <option value="PATHOLOGY">Pathology</option>
                            <option value="RADIOLOGY">Radiology</option>
                            <option value="CARDIOLOGY">Cardiology</option>
                            <option value="MICROBIOLOGY">Microbiology</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600">
                            Source Type
                          </label>
                          <select
                            value={reportForm.sourceType}
                            onChange={(e) =>
                              setReportForm((prev) => ({ ...prev, sourceType: e.target.value }))
                            }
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
  const doctor = data?.doctor
  const todayQueue = liveEnabled && doctor && selectedDate === todayIso()
  useEffect(() => {
    if (!liveEnabled || !doctor?.id) return
    let seq = 0
    let retry
    const load = async () => {
      clearTimeout(retry)
      const read = ++seq
      try {
        const [queue, pause] = await Promise.all([
          apiRequest(`/v1/appointments/queue?hospitalId=${doctor.hospitalId}&doctorId=${doctor.id}&date=${selectedDate}&activeOnly=false`),
          apiRequest('/v1/doctors/me/queue-paused'),
        ])
        if (read !== seq) return
        setSyncFailed(false)
        setData(prev => ({ ...prev, queue }))
        setPaused(pause)
      } catch {
        if (read !== seq) return
        setSyncFailed(true)
        retry = setTimeout(load, 20000)
      }
    }
    load()
    const stop = onRefresh(dashboard, load)
    return () => { seq++; clearTimeout(retry); stop() }
  }, [liveEnabled, doctor?.id, doctor?.hospitalId, selectedDate])

  async function toggleQueue() {
    setSavingQueue(true)
    setError('')
    try {
      await apiRequest('/v1/doctors/me/queue-paused?paused=' + !paused, { method: 'PUT' })
      setPaused(!paused)
    } catch (err) { setError(err.message) }
    finally { setSavingQueue(false) }
  }

  const queue = data?.queue || []
  const nextPatient = queue.find(a => ['BOOKED', 'WAITING'].includes(a.status))
  const reports = data?.reports || []
  const notifications = data?.notifications || []

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFC]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#123B70] to-[#0D9488] p-8 text-white shadow-lg">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              Doctor Portal
            </span>
            <h1 className="mt-3 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold">
              {data?.doctor?.fullName || user?.email}
            </h1>
            <p className="mt-1 text-sm text-teal-100">
              {data?.doctor?.specialization || 'Doctor Profile'} •{' '}
              {data?.doctor?.department || 'OPD'}
            </p>
            {accounts && !beta && user?.role === 'DOCTOR' && <Link to="/profile"
              className="mt-4 inline-flex rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#123B70]">
              Profile &amp; availability
            </Link>}
          </div>

          {application}
          {accounts && !beta && user?.role === 'DOCTOR' && data?.doctor &&
            <EmergencyLeave key={user.id} refreshQueue={refreshQueue}/>}
          {syncFailed && <p role="status" className="mt-4 text-sm text-amber-800">
            Appointment updates delayed. Retrying automatically.
          </p>}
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
              Loading OPD queue and diagnostic workload...
            </div>
          ) : (
            <>
              {/* Live OPD Queue */}
              <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      OPD Consultation Queue
                    </h2>
                    <p className="text-xs text-slate-500">
                      Review scheduled tokens, start consultations, or launch clinical charting.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-slate-600">Queue Date</label>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                {todayQueue && <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-bold">
                  <button className="rounded-xl bg-[#123B70] px-4 py-2 text-white disabled:opacity-50"
                    disabled={paused || !nextPatient || queue.some(a => a.status === 'IN_CONSULTATION')}
                    onClick={() => localClinic?startVisit(nextPatient):handleStatusChange(nextPatient.id, 'IN_CONSULTATION')}>Call next</button>
                  <button className="rounded-xl border border-teal-700 px-4 py-2 text-teal-800"
                    onClick={toggleQueue} disabled={savingQueue}>{paused ? 'Resume queue' : 'Pause queue'}</button>
                  {paused && <span className="text-amber-800">Queue paused</span>}
                </div>}
                {queue.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    No appointments scheduled for {selectedDate}.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {queue.map((appt) => (
                      <div
                        key={appt.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            Token #{appt.tokenNumber ?? '-'} • Patient #{appt.patientId} •{' '}
                            {appt.slotTime ? String(appt.slotTime).slice(0, 5) : 'Walk-in'}
                          </p>
                          <p className="text-xs text-slate-600">
                            {appt.chiefComplaint || 'General consultation'} ({appt.status})
                          </p>
                        </div>
                        {localClinic && appt.status==='COMPLETED' && <Amendment visit={appt}/>}
                        {localClinic && (appt.status==='IN_CONSULTATION'||todayQueue && ['BOOKED','WAITING'].includes(appt.status)) &&
                          <div className="flex flex-wrap gap-2">
                            <button type="button" className="rounded-xl bg-[#123B70] px-4 py-2 font-bold text-white disabled:opacity-50"
                              disabled={starting||selectedAppointment?.id===appt.id||appt.status!=='IN_CONSULTATION'&&(paused||queue.some(a=>a.status==='IN_CONSULTATION'))}
                              onClick={()=>startVisit(appt)}>
                              {appt.status==='IN_CONSULTATION'?'Resume consultation':'Start Consultation'}
                            </button>
                            {appt.status!=='IN_CONSULTATION'&&<button className="rounded-xl bg-slate-200 px-3 py-2 font-semibold"
                              onClick={()=>handleStatusChange(appt.id,'NO_SHOW')}>No Show</button>}
                          </div>}
                        {!localClinic && ['BOOKED', 'WAITING', 'IN_CONSULTATION'].includes(appt.status) && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenConsult(appt)}
                              className="rounded-xl border border-[#123B70] bg-white px-3 py-1.5 text-xs font-bold text-[#123B70] hover:bg-slate-50"
                            >
                              Consult Patient
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(appt.id, 'IN_CONSULTATION')}
                              disabled={todayQueue && (paused || appt.status === 'IN_CONSULTATION')}
                              className="rounded-xl bg-[#123B70] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Start
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(appt.id, 'COMPLETED')}
                              className="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(appt.id, 'NO_SHOW')}
                              className="rounded-xl bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                            >
                              No Show
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Active Patient Clinical Workspace */}
              {localClinic && selectedAppointment && queue.some(a=>a.id===selectedAppointment.id&&a.status==='IN_CONSULTATION') &&
                <Consultation key={selectedAppointment.id} id={selectedAppointment.id}
                  onClose={()=>setSelectedAppointment(null)} onComplete={()=>{
                    setActionMessage('Consultation completed. The patient summary is available.')
                    setSelectedAppointment(null)
                    refreshQueue().catch(()=>setSyncFailed(true))
                    window.scrollTo({top:0})
                  }}>{diagnosticForm}</Consultation>}
              {!localClinic && selectedAppointment && (
                <section className="mt-8 rounded-3xl border border-teal-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      Consultation Workspace — Patient #{selectedAppointment.patientId} (Token #
                      {selectedAppointment.tokenNumber ?? '-'})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSelectedAppointment(null)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                    >
                      Close Workspace
                    </button>
                  </div>

                  {patientLoading ? (
                    <p className="mt-3 text-xs text-slate-500">Loading patient summary...</p>
                  ) : patientDetails ? (
                    <div className="mt-3 grid gap-3 rounded-2xl bg-slate-50 p-4 text-xs sm:grid-cols-4">
                      <div>
                        <span className="font-semibold text-slate-500">Patient Name</span>
                        <p className="font-bold text-slate-900">{patientDetails.fullName}</p>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">Health ID</span>
                        <p className="font-bold text-slate-900">
                          {patientDetails.madeasiHealthId}
                        </p>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">Allergies</span>
                        <p className="text-slate-800">
                          {patientDetails.allergiesSummary || 'None reported'}
                        </p>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">Chronic Conditions</span>
                        <p className="text-slate-800">
                          {patientDetails.chronicConditions || 'None reported'}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {!beta && <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    <form onSubmit={handleSaveHealthRecord} className="space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        Create Clinical Health Record
                      </h3>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Diagnosis
                        </label>
                        <input
                          type="text"
                          value={recordForm.diagnosis}
                          onChange={(e) =>
                            setRecordForm((prev) => ({ ...prev, diagnosis: e.target.value }))
                          }
                          placeholder="Clinical diagnosis or impression"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">
                          Clinical Notes
                        </label>
                        <textarea
                          rows={2}
                          value={recordForm.clinicalNotes}
                          onChange={(e) =>
                            setRecordForm((prev) => ({ ...prev, clinicalNotes: e.target.value }))
                          }
                          placeholder="Examination observations & plan..."
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <input
                          type="date"
                          value={recordForm.followUpDate}
                          onChange={(e) =>
                            setRecordForm((prev) => ({ ...prev, followUpDate: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                        />
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={recordForm.isConfidential}
                            onChange={(e) =>
                              setRecordForm((prev) => ({
                                ...prev,
                                isConfidential: e.target.checked,
                              }))
                            }
                          />
                          Mark Confidential
                        </label>
                        <button
                          type="submit"
                          disabled={savingRecord}
                          className="rounded-xl bg-[#123B70] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                        >
                          {savingRecord ? 'Saving...' : 'Save Record'}
                        </button>
                      </div>
                    </form>

                    {diagnosticForm}
                  </div>}
                </section>
              )}

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Ordered Diagnostic Reports ({reports.length})
                  </h2>
                  {reports.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No diagnostic orders yet.</p>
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
                              Patient #{rep.patientId} • {rep.reportCode}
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

                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Doctor Notifications ({notifications.length})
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
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default DoctorDashboard
