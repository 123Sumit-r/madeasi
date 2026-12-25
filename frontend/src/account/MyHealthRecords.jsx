import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarDays, CalendarPlus, ClipboardList, FileHeart, LockKeyhole, Pill, Search, Stethoscope } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { control, panel, primary, secondary, todayIST } from './doctor'
import { matches, measurements, noteFields, sharingLabel, visitPath } from './medical'
import { PdfActions, PrescriptionView } from './Prescriptions'
import { setBookingFamilyTarget, setFollowUpTarget } from './reception'

const heading = 'text-lg font-extrabold text-[#123B70]'
const formatDate = (value) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const formatTime = (value) =>
  new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST'

const FOLLOW_UP_BADGE = {
  OVERDUE: 'bg-red-100 text-red-900',
  RECOMMENDED: 'bg-amber-100 text-amber-900',
  BOOKED: 'bg-teal-100 text-teal-900',
  COMPLETED: 'bg-slate-200 text-slate-800',
  CANCELLED: 'bg-slate-100 text-slate-500',
}

function HealthSummaryCard({ profile, showProfileLink = true }) {
  const display = (val) => (val && val !== 'UNKNOWN' && String(val).trim() ? val : 'Not provided')
  return (
    <div className="rounded-2xl bg-slate-50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-[#123B70]">Health Summary</h3>
          <p className="text-xs text-slate-600">
            {profile?.full_name ? <strong>{profile.full_name} · </strong> : null}
            Health ID: <strong>{profile?.madeasi_health_id || '—'}</strong>
            {profile?.age != null ? ` · ${profile.age} yrs` : ''}
          </p>
        </div>
        {showProfileLink && (
          <Link className="text-xs font-bold text-teal-800 hover:underline" to="/profile">
            Manage medical profile →
          </Link>
        )}
      </div>
      <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-white p-3">
          <dt className="font-semibold text-slate-500">Blood Group</dt>
          <dd className="mt-1 font-bold text-slate-900">{display(profile?.blood_group)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3">
          <dt className="font-semibold text-slate-500">Known Allergies</dt>
          <dd className="mt-1 font-semibold text-slate-900">{display(profile?.allergies_summary)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3">
          <dt className="font-semibold text-slate-500">Existing Conditions</dt>
          <dd className="mt-1 font-semibold text-slate-900">{display(profile?.chronic_conditions)}</dd>
        </div>
        <div className="rounded-xl bg-white p-3">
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
    if (!window.confirm(grant ? 'Share previous consultation summaries for this live checkup?' : 'Withdraw history access for this consultation?')) return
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
    ? followUps.filter((f) => ['OVERDUE', 'RECOMMENDED', 'BOOKED'].includes(f.status))
    : followUps

  if (!items.length) {
    return compact ? null : (
      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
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
                {fu.status}
              </span>
              <strong className="text-sm text-[#123B70]">{fu.doctor_name}</strong>
              <span className="text-slate-600">· {fu.hospital_name}</span>
            </div>
            <p className="text-slate-700">
              Patient: <strong>{fu.patient_name}</strong> · Prior visit: {fu.previous_visit_date} · Target: <strong>{fu.recommended_date}</strong>
            </p>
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
}) {
  const navigate = useNavigate()
  const [filters, setFilters] = useState({})
  const [actionError, setActionError] = useState('')

  const records = data?.records || []
  const followUps = data?.followUps || []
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
    setFollowUpTarget({
      followUpId: fu.id,
      patientId: fu.patient_id,
      hospitalId: fu.hospital_id,
      doctorId: fu.doctor_id,
      recommendedDate: targetDate,
      reason: fu.reason,
      patientName: fu.patient_name,
      isFamily: isFamilyContext,
    })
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
        followUp: {
          followUpId: fu.id,
          patientId: fu.patient_id,
          hospitalId: fu.hospital_id,
          doctorId: fu.doctor_id,
          recommendedDate: targetDate,
          reason: fu.reason,
          patientName: fu.patient_name,
          isFamily: isFamilyContext,
        },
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

  if (error) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>
  if (loading || !data) return <p role="status" className="text-sm text-slate-600">Loading health records...</p>

  return (
    <div className="space-y-6">
      <HealthSummaryCard profile={data.profile} showProfileLink={showProfileLink} />

      {!isFamilyContext && data.access?.map((v) => (
        <VisitAccessBanner key={v.id} visit={v} reload={onRefresh} />
      ))}

      <div className="space-y-3">
        <h3 className={heading}>Follow-up Recommendations ({followUps.length})</h3>
        {actionError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-800">{actionError}</p>}
        <FollowUpList followUps={followUps} onBook={launchFollowUpBooking} onCancel={cancelFollowUp} />
      </div>

      <div className="space-y-4">
        <h3 className={heading}>Consultation Records &amp; Prescriptions</h3>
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
                <Search size={13} className="mr-1 inline" />Search records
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
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                              hasRx ? 'bg-teal-50 text-teal-900' : 'bg-slate-100 text-slate-600'
                            }`}>
                              <Pill size={13} />
                              {hasRx ? `${r.prescriptions.length} Prescription${r.prescriptions.length > 1 ? 's' : ''}` : 'No prescription issued'}
                            </span>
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
                                View Prescription · Version {rx.version} · {rx.status}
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
    </div>
  )
}

export default function MyHealthRecords({ history }) {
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
              Health Summary, Consultation Records, Prescriptions &amp; Follow-up Recommendations
            </p>
          </div>
        </div>
        <button type="button" className={secondary} onClick={refresh}>
          Refresh Records
        </button>
      </div>

      <HealthRecordsPanel data={data} error={error} loading={!data && !error} onRefresh={refresh} />
    </section>
  )
}
