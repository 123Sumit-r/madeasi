import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  FlaskConical,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  FileHeart,
  HeartPulse,
  LockKeyhole,
  Pill,
  Search,
  Stethoscope,
} from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { control, panel, primary, secondary, todayIST } from './doctor'
import { matches, measurements, noteFields, sharingLabel, visitPath } from './medical'
import { prescriptionList } from './prescription'
import { PdfActions, PrescriptionView } from './Prescriptions'
import { extractDob, formatPatientAge } from './profile'
import { setBookingFamilyTarget, setFollowUpTarget } from './reception'

import { LabRecords } from './LabRecords'

const heading = 'text-lg font-extrabold text-[#123B70]'
const formatDate = (value) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const formatTime = (value) =>
  new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST'
const stamp = (value) =>
  new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) + ' IST'

const FOLLOW_UP_BADGE = {
  OVERDUE: 'bg-red-100 text-red-900',
  RECOMMENDED: 'bg-amber-100 text-amber-900',
  BOOKED: 'bg-teal-100 text-teal-900',
  COMPLETED: 'bg-slate-200 text-slate-800',
  CANCELLED: 'bg-slate-100 text-slate-500',
}

const TABS = [
  { id: 'summary', label: 'Health Summary', icon: HeartPulse },
  { id: 'consultations', label: 'Consultation History', icon: Stethoscope },
  { id: 'prescriptions', label: 'My Prescriptions', icon: Pill },
  { id: 'followups', label: 'Follow-up Appointments', icon: CalendarCheck2 },
  { id: 'labs', label: 'Lab Reports', icon: FlaskConical },
]

function HealthSummaryCard({ profile, showProfileLink = true }) {
  const display = (val) => (val && val !== 'UNKNOWN' && String(val).trim() ? val : 'Not provided')
  const dob = extractDob(profile?.date_of_birth || profile?.dateOfBirth)
  const ageLabel = formatPatientAge(profile)
  return (
    <div className="rounded-2xl bg-slate-50 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-[#123B70]">Health Summary</h3>
          <p className="text-xs text-slate-600">
            {profile?.full_name ? <strong>{profile.full_name} · </strong> : null}
            MADEASI Health ID: <strong>{profile?.madeasi_health_id || '—'}</strong>
          </p>
        </div>
        {showProfileLink && (
          <Link className="text-xs font-bold text-teal-800 hover:underline" to="/profile">
            Manage medical profile →
          </Link>
        )}
      </div>
      <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl bg-white p-3.5 border border-slate-100">
          <dt className="font-semibold text-slate-500">Patient Name</dt>
          <dd className="mt-1 font-bold text-slate-900">{display(profile?.full_name)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3.5 border border-slate-100">
          <dt className="font-semibold text-slate-500">MADEASI Health ID</dt>
          <dd className="mt-1 font-bold text-slate-900">{display(profile?.madeasi_health_id)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3.5 border border-slate-100">
          <dt className="font-semibold text-slate-500">Age &amp; Date of Birth</dt>
          <dd className="mt-1 font-bold text-slate-900">
            {ageLabel}
            <span className="block text-[11px] font-medium text-slate-500">
              DOB: {dob || 'Not provided'}
            </span>
          </dd>
        </div>
        <div className="rounded-xl bg-white p-3.5 border border-slate-100">
          <dt className="font-semibold text-slate-500">Blood Group</dt>
          <dd className="mt-1 font-bold text-slate-900">{display(profile?.blood_group)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3.5 border border-slate-100">
          <dt className="font-semibold text-slate-500">Known Allergies</dt>
          <dd className="mt-1 font-semibold text-slate-900">{display(profile?.allergies_summary)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3.5 border border-slate-100">
          <dt className="font-semibold text-slate-500">Existing Medical Conditions</dt>
          <dd className="mt-1 font-semibold text-slate-900">{display(profile?.chronic_conditions)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3.5 border border-slate-100 sm:col-span-2 lg:col-span-3">
          <dt className="font-semibold text-slate-500">Current Medications</dt>
          <dd className="mt-1 font-semibold text-slate-900">{display(profile?.current_medications)}</dd>
        </div>
      </dl>
    </div>
  )
}

function VisitAccessBanner({ visit, reload }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const status = sharingLabel(visit)
  const granted = status === 'GRANTED'

  async function decide(grant) {
    if (!window.confirm(grant ? 'Share previous consultation summaries, prescriptions, pending tests and released lab reports with this doctor for this live checkup?' : 'Withdraw history access for this consultation?')) return
    setBusy(true)
    setError('')
    try {
      await apiRequest(`${visitPath}${visit.id}/consent?grant=${grant}`, { method: 'POST' })
      reload()
    } catch {
      setError('Unable to update sharing decision. Refresh and retry.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm">
      <h3 className={heading}>
        <LockKeyhole size={18} className="mr-2 inline" />
        {status === 'REQUESTED' ? 'History access requested' : 'History sharing for active visit'}
      </h3>
      <p>Sharing includes previous consultation summaries, prescriptions, pending tests and released lab reports.</p>
      <p className="font-bold">{visit.doctor} · {visit.hospital} · {formatDate(visit.appointment_date)}</p>
      <p role="status" className="text-xs font-semibold text-teal-900">
        {granted ? `Access granted until ${formatTime(visit.expires_at)}` : status === 'REVOKED' ? 'Access withdrawn' : status === 'EXPIRED' ? 'Access expired' : 'History is private'}
      </p>
      <div className="flex flex-wrap gap-2">
        {!granted && <button type="button" className={primary + ' text-xs'} disabled={busy} onClick={() => decide(true)}>Grant access</button>}
        {(granted || status === 'REQUESTED') && (
          <button type="button" disabled={busy} className={secondary + ' text-xs'} onClick={() => decide(false)}>
            {granted ? 'Revoke access' : 'Decline'}
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </section>
  )
}

export function FollowUpList({ followUps = [], onBook, onCancel, compact = false }) {
  const [busyId, setBusyId] = useState(null)
  const items = compact
    ? followUps.filter((f) => ['WAITING_FOR_REPORT','OVERDUE', 'RECOMMENDED', 'BOOKED'].includes(f.status))
    : followUps

  if (!items.length) {
    return compact ? null : (
      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
        No follow-up recommendations recorded yet.
      </p>
    )
  }

  return (
    <div className="space-y-2.5">
      {items.map((fu) => (
        <article key={fu.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 font-bold ${FOLLOW_UP_BADGE[fu.status] || 'bg-slate-200 text-slate-700'}`}>
                {fu.status.replaceAll('_',' ')}
              </span>
              <strong className="text-sm text-[#123B70]">{fu.doctor_name}</strong>
              <span className="text-slate-600">· {fu.hospital_name}</span>
            </div>
            <p className="text-slate-700">
              Patient: <strong>{fu.patient_name}</strong> · Prior visit: {fu.previous_visit_date} · Target: <strong>{fu.recommended_date || 'No fixed date'}</strong>
            </p>
            {fu.follow_up_type==='REPORT_BASED' && <p className="text-teal-800">{fu.available_count} of {fu.required_count} required reports available · {fu.report_refs}
              {fu.review_deadline && ' · Review by '+fu.review_deadline}</p>}
            {fu.instructions && <p>{fu.instructions}</p>}
            <p className="text-slate-600">Reason: {fu.reason}</p>
            {fu.booked_appointment_id && (
              <p className="font-semibold text-teal-800">
                Linked Appointment #{fu.booked_appointment_id} · {fu.booked_date} {fu.booked_slot ? String(fu.booked_slot).slice(0, 5) + ' IST' : ''} ({String(fu.booked_status || '').replaceAll('_', ' ')})
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {['RECOMMENDED', 'OVERDUE'].includes(fu.status) && onBook && (
              <button
                type="button"
                className={primary + ' inline-flex items-center gap-1.5 text-xs py-2'}
                onClick={() => onBook(fu)}
              >
                <CalendarPlus size={14} /> Book Follow-up
              </button>
            )}
            {['RECOMMENDED', 'OVERDUE'].includes(fu.status) && onCancel && (
              <button
                type="button"
                disabled={busyId === fu.id}
                className="rounded-xl border border-red-200 bg-white px-3 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                onClick={async () => {
                  setBusyId(fu.id)
                  try { await onCancel(fu.id) } finally { setBusyId(null) }
                }}
              >
                {busyId === fu.id ? 'Cancelling...' : 'Cancel Follow-up'}
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  )
}

export function HealthRecordsPanel({
  data,
  error,
  loading,
  onRefresh,
  familyLinkId = null,
  showProfileLink = true,
  isFamilyContext = false,
  requestedTab = null,
}) {
  const navigate = useNavigate()
  const [tabState, setTabState] = useState({ id: 'summary', seq: 0 })
  const [filters, setFilters] = useState({})
  const [rxFilters, setRxFilters] = useState({})
  const [actionError, setActionError] = useState('')
  const activeTab = requestedTab && requestedTab.seq > tabState.seq ? requestedTab.key : tabState.id
  const setActiveTab = (id) => setTabState({ id, seq: Date.now() })

  const records = data?.records || []
  const followUps = data?.followUps || []
  const allPrescriptions = prescriptionList(records)
  const filteredPrescriptions = prescriptionList(records, rxFilters)
  const visible = records.filter((rec) => {
    if (matches(rec, filters)) return true
    const rxText = (rec.prescriptions || [])
      .flatMap((rx) => [rx.document?.plan?.diagnosis, ...(rx.document?.plan?.medicines || []).map((m) => m.name)])
      .join(' ')
      .toLowerCase()
    if (filters.q || filters.search) {
      const q = (filters.search || filters.q || '').trim().toLowerCase()
      if (rxText.includes(q)) return matches(rec, { ...filters, search: '' })
    }
    return false
  })

  function launchFollowUpBooking(fu) {
    const today = todayIST()
    const targetDate = fu.recommended_date && fu.recommended_date >= today ? fu.recommended_date : today
    const payload = {
      followUpId: fu.id, previous: fu.original_appointment_id, reports: fu.report_refs,
      patientId: fu.patient_id,
      hospitalId: fu.hospital_id,
      doctorId: fu.doctor_id,
      recommendedDate: targetDate,
      reason: fu.reason,
      patientName: fu.patient_name,
      isFamily: isFamilyContext,
    }
    setFollowUpTarget(payload)
    if (isFamilyContext && fu.patient_id) {
      setBookingFamilyTarget(fu.patient_id)
    }
    navigate(`/search/hospitals/${fu.hospital_id}/doctors/${fu.doctor_id}`, {
      state: {
        discovery: {
          book: true,
          date: targetDate,
          visit: 'FOLLOW_UP',
        },
        followUp: payload,
      },
    })
  }

  async function cancelFollowUp(id) {
    setActionError('')
    try {
      await apiRequest(`/v1/follow-ups/${id}/cancel`, { method: 'POST', body: { reason: 'Cancelled by patient' } })
      onRefresh?.()
    } catch (e) {
      setActionError(e.message || 'Could not cancel follow-up.')
    }
  }

  function inputProps(key) {
    return {
      name: key,
      className: control,
      value: filters[key] || '',
      onChange: (e) => setFilters((prev) => ({ ...prev, [key]: e.target.value })),
    }
  }

  function rxInputProps(key) {
    return {
      name: `prescription-${key}`,
      className: control,
      value: rxFilters[key] || '',
      onChange: (e) => setRxFilters((prev) => ({ ...prev, [key]: e.target.value })),
    }
  }

  const tabCount = {
    consultations: records.length,
    prescriptions: allPrescriptions.length,
    followups: followUps.length,
  }

  if (error) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>
  if (loading || !data) return <p role="status" className="text-sm text-slate-600">Loading health records...</p>

  return (
    <div className="space-y-5">
      {!isFamilyContext && data.access?.map((v) => (
        <VisitAccessBanner key={v.id} visit={v} reload={onRefresh} />
      ))}

      <div
        role="tablist"
        aria-label="My Health Records sections"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:flex sm:flex-wrap"
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const selected = activeTab === id
          const count = tabCount[id]
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${familyLinkId || 'self'}-${id}`}
              aria-selected={selected}
              aria-controls={`panel-${familyLinkId || 'self'}-${id}`}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition sm:justify-start ${
                selected
                  ? 'bg-[#123B70] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white hover:text-[#123B70]'
              }`}
            >
              <Icon size={15} className="shrink-0" />
              <span>{label}</span>
              {count != null && (
                <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${
                  selected ? 'bg-white/20 text-white' : 'bg-white text-[#123B70]'
                }`}>
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {activeTab === 'summary' && (
        <div
          role="tabpanel"
          id={`panel-${familyLinkId || 'self'}-summary`}
          aria-labelledby={`tab-${familyLinkId || 'self'}-summary`}
          className="space-y-4"
        >
          <HealthSummaryCard profile={data.profile} showProfileLink={showProfileLink} />
        </div>
      )}

      {activeTab === 'consultations' && (
        <div
          role="tabpanel"
          id={`panel-${familyLinkId || 'self'}-consultations`}
          aria-labelledby={`tab-${familyLinkId || 'self'}-consultations`}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={heading}>Consultation History ({records.length})</h3>
          </div>
          {records.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
              <ClipboardList className="mx-auto mb-2 text-teal-700" />
              <p className={heading}>No completed consultations yet</p>
              <p className="mt-1 text-xs text-slate-600">
                Completed visit summaries, follow-up advice, and prescriptions appear here automatically.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-3 text-xs font-semibold sm:grid-cols-2 lg:grid-cols-4">
                <label>
                  <Search size={13} className="mr-1 inline" />Search consultations
                  <input {...inputProps('search')} type="search" placeholder="Doctor, diagnosis, or hospital" />
                </label>
                <label className="min-w-0">
                  Hospital
                  <select {...inputProps('hospital')}>
                    <option value="">All</option>
                    {[...new Set(records.map((r) => r.hospital).filter(Boolean))].sort().map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  Doctor
                  <select {...inputProps('doctor')}>
                    <option value="">All</option>
                    {[...new Set(records.map((r) => r.doctor).filter(Boolean))].sort().map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label>From<input type="date" {...inputProps('from')} /></label>
                  <label>To<input type="date" min={filters.from} {...inputProps('to')} /></label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span role="status" className="text-slate-600">
                  Showing {visible.length} of {records.length} consultations · Latest first
                </span>
                <button type="button" className="font-bold text-teal-800 hover:underline" onClick={() => setFilters({})}>
                  Clear filters
                </button>
              </div>

              {visible.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">
                  No consultation records match these filters.
                </p>
              ) : (
                <ol className="space-y-4">
                  {visible.map((r) => {
                    const openFollowUp = followUps.find(
                      (f) => f.original_appointment_id === r.appointment_id && ['RECOMMENDED', 'OVERDUE'].includes(f.status)
                    )
                    const hasRx = r.prescriptions && r.prescriptions.length > 0
                    return (
                      <li key={r.id}>
                        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex items-start gap-3">
                              <span className="rounded-xl bg-blue-50 p-2.5 text-[#1685D4]">
                                <Stethoscope size={20} />
                              </span>
                              <div>
                                <p className="text-xs font-bold text-teal-800">
                                  {formatDate(r.visit_date)} · {formatTime(r.visit_date)}
                                </p>
                                <h4 className="text-base font-extrabold text-[#123B70]">{r.doctor}</h4>
                                <p className="text-xs text-slate-600">{r.specialization} · {r.hospital}</p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {hasRx ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('prescriptions')}
                                  className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 font-bold text-teal-900 hover:bg-teal-100"
                                >
                                  <Pill size={13} />
                                  {r.prescriptions.length} Prescription{r.prescriptions.length > 1 ? 's' : ''}
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-600">
                                  <Pill size={13} />
                                  No prescription issued
                                </span>
                              )}
                              {openFollowUp && (
                                <button
                                  type="button"
                                  className={primary + ' inline-flex items-center gap-1 text-xs py-1.5'}
                                  onClick={() => launchFollowUpBooking(openFollowUp)}
                                >
                                  <CalendarPlus size={13} /> Book Follow-up
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-2">
                            <p><strong>Diagnosis:</strong> {r.diagnosis}</p>
                            {r.details?.complaint && <p><strong>Reason for visit:</strong> {r.details.complaint}</p>}
                            {r.symptoms && <p><strong>Symptoms:</strong> {r.symptoms}</p>}
                            {r.details?.observations && <p><strong>Findings:</strong> {r.details.observations}</p>}
                            {r.details?.advice && <p className="sm:col-span-2"><strong>Medical advice:</strong> {r.details.advice}</p>}
                            {r.details?.interpretation && <p>Clinical interpretation · {r.details.interpretation}</p>}
                            {(r.followUpDate || r.details?.followUp) && (
                              <p className="sm:col-span-2 flex items-center gap-1.5 font-semibold text-teal-900">
                                <CalendarDays size={14} />
                                Follow-up: {r.followUpDate ? formatDate(r.followUpDate) : ''} {r.details?.followUp ? `· ${r.details.followUp}` : ''}
                              </p>
                            )}
                          </div>

                          {r.amendments?.map((m, idx) => (
                            <div key={idx} className="rounded-xl bg-amber-50 p-3 text-xs text-amber-950">
                              <p className="font-bold">Correction · {m.author} · {formatDate(m.created)}</p>
                              <p>{m.correction}</p>
                              <p className="text-[11px] opacity-80">Reason: {m.reason}</p>
                            </div>
                          ))}

                          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-2 text-xs">
                            <details className="w-full">
                              <summary className="cursor-pointer font-bold text-[#123B70]">View Consultation</summary>
                              <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4">
                                {r.measurements && (
                                  <div className="flex flex-wrap gap-2">
                                    {Object.entries(measurements).map(([k, [label, unit]]) =>
                                      r.measurements[k] != null && (
                                        <span key={k} className="rounded-lg bg-white px-2.5 py-1 text-xs text-[#123B70]">
                                          {label}: <b>{r.measurements[k]} {unit}</b>
                                        </span>
                                      )
                                    )}
                                  </div>
                                )}
                                <dl className="grid gap-3 sm:grid-cols-2">
                                  {Object.entries(noteFields).map(([k, label]) => {
                                    const val = r.details?.[k] ?? r[k]
                                    return val ? (
                                      <div key={k}>
                                        <dt className="font-bold text-slate-500">{label}</dt>
                                        <dd className="whitespace-pre-wrap text-slate-800">{val}</dd>
                                      </div>
                                    ) : null
                                  })}
                                </dl>
                              </div>
                            </details>

                            {r.prescriptions?.map((rx) => (
                              <details key={rx.id} className="w-full">
                                <summary className="cursor-pointer font-bold text-teal-800">
                                  Linked Prescription · RX-{r.appointment_id} · Version {rx.version} · {rx.status}
                                </summary>
                                <div className="mt-3 space-y-3">
                                  <PrescriptionView rx={rx} visit={rx.document.visit} plan={rx.document.plan} />
                                  <PdfActions
                                    rx={rx}
                                    fetchPdf={
                                      familyLinkId
                                        ? () => apiRequest(`/v1/family-members/${familyLinkId}/prescriptions/${rx.id}/pdf`, { download: true })
                                        : undefined
                                    }
                                  />
                                </div>
                              </details>
                            ))}
                          </div>
                        </article>
                      </li>
                    )
                  })}
                </ol>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'prescriptions' && (
        <div
          role="tabpanel"
          id={`panel-${familyLinkId || 'self'}-prescriptions`}
          aria-labelledby={`tab-${familyLinkId || 'self'}-prescriptions`}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={heading}>My Prescriptions ({allPrescriptions.length})</h3>
          </div>

          {!allPrescriptions.length ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <Pill className="mx-auto mb-2 text-teal-700" />
              <p className="text-sm font-bold text-[#123B70]">No prescriptions available yet.</p>
              <p className="mt-1 text-xs text-slate-600">
                Prescriptions issued during consultations will appear here automatically.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-3 text-xs font-semibold sm:grid-cols-2 lg:grid-cols-4">
                <label>
                  <Search size={13} className="mr-1 inline" />Search prescriptions
                  <input {...rxInputProps('q')} type="search" placeholder="Medicine, doctor, or RX reference" />
                </label>
                <label className="min-w-0">
                  Hospital
                  <select {...rxInputProps('hospital')}>
                    <option value="">All</option>
                    {[...new Set(allPrescriptions.map((x) => x.rx.document.visit.hospital).filter(Boolean))].sort().map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  Doctor
                  <select {...rxInputProps('doctor')}>
                    <option value="">All</option>
                    {[...new Set(allPrescriptions.map((x) => x.rx.document.visit.doctor).filter(Boolean))].sort().map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label>Issued from<input type="date" {...rxInputProps('from')} /></label>
                  <label>Issued to<input type="date" min={rxFilters.from} {...rxInputProps('to')} /></label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span role="status" className="text-slate-600">
                  {filteredPrescriptions.length} {filteredPrescriptions.length === 1 ? 'prescription version' : 'prescription versions'} · Latest first
                </span>
                <button type="button" className="font-bold text-teal-800 hover:underline" onClick={() => setRxFilters({})}>
                  Clear prescription filters
                </button>
              </div>

              {!filteredPrescriptions.length ? (
                <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">
                  No prescriptions match these filters.
                </p>
              ) : (
                <div className="space-y-4">
                  {filteredPrescriptions.map(({ rx }) => {
                    const { visit, plan } = rx.document
                    const activeRx = rx.status === 'ISSUED'
                    return (
                      <article key={rx.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-extrabold text-[#123B70]">
                                RX-{visit.appointment} · Version {rx.version}
                              </h4>
                              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                activeRx ? 'bg-teal-100 text-teal-900' : 'bg-red-100 text-red-900'
                              }`}>
                                {rx.status}{activeRx ? '' : ' · Do not use'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              Issued {stamp(rx.issued)} · <strong>{visit.doctor}</strong> · {visit.hospital}
                            </p>
                            {plan.medicines?.length > 0 && (
                              <p className="mt-1 text-xs text-slate-700">
                                <strong>Medicines:</strong> {plan.medicines.map((m) => `${m.name} (${m.strength})`).join(', ')}
                              </p>
                            )}
                            {rx.closed && (
                              <p className="mt-1 text-xs font-semibold text-red-800">
                                {stamp(rx.closed)} · {rx.reason}
                              </p>
                            )}
                          </div>
                        </div>

                        <details className="w-full text-xs">
                          <summary className="cursor-pointer font-bold text-teal-800">
                            View Prescription · Version {rx.version} · {rx.status}
                          </summary>
                          <div className="mt-3 space-y-3">
                            <PrescriptionView rx={rx} visit={visit} plan={plan} />
                          </div>
                        </details>

                        <div className="border-t border-slate-100 pt-3">
                          <PdfActions
                            rx={rx}
                            fetchPdf={
                              familyLinkId
                                ? () => apiRequest(`/v1/family-members/${familyLinkId}/prescriptions/${rx.id}/pdf`, { download: true })
                                : undefined
                            }
                          />
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'labs' && <div role="tabpanel" id={`panel-${familyLinkId || 'self'}-labs`} aria-labelledby={`tab-${familyLinkId || 'self'}-labs`}>
        <LabRecords link={familyLinkId} followUps={followUps} book={launchFollowUpBooking}/>
      </div>}
      {activeTab === 'followups' && (
        <div
          role="tabpanel"
          id={`panel-${familyLinkId || 'self'}-followups`}
          aria-labelledby={`tab-${familyLinkId || 'self'}-followups`}
          className="space-y-3"
        >
          <h3 className={heading}>Follow-up Appointments ({followUps.length})</h3>
          {actionError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-800">{actionError}</p>}
          <FollowUpList followUps={followUps} onBook={launchFollowUpBooking} onCancel={cancelFollowUp} />
        </div>
      )}
    </div>
  )
}

export default function MyHealthRecords({ history, requestedTab = null }) {
  const { value: data, error, refresh } = history
  return (
    <section
      id="my-health-records"
      aria-label="My Health Records"
      className={panel + ' mt-8 scroll-mt-24 space-y-5 wrap-anywhere text-slate-700'}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-teal-50 p-3 text-teal-700">
            <FileHeart />
          </span>
          <div>
            <h2 className="text-xl font-extrabold text-[#123B70]">My Health Records</h2>
            <p className="text-xs text-slate-500">
              Health Summary, Consultation History, Prescriptions, Follow-up Appointments &amp; Lab Reports
            </p>
          </div>
        </div>
        <button type="button" className={secondary} onClick={refresh}>
          Refresh Records
        </button>
      </div>

      <HealthRecordsPanel
        data={data}
        error={error}
        loading={!data && !error}
        onRefresh={refresh}
        requestedTab={requestedTab}
      />
    </section>
  )
}
