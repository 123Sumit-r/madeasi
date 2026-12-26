import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarPlus, Check, Edit3, Eye, LockKeyhole, ShieldAlert, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { dashboard, onRefresh } from '../services/live'
import { control, panel, primary, secondary, todayIST } from './doctor'
import { HealthRecordsPanel } from './MyHealthRecords'
import { RELATIONSHIPS, setBookingFamilyTarget } from './reception'

function isMinorDob(dob) {
  if (!dob) return false
  const birth = new Date(dob + 'T00:00:00Z')
  const today = new Date(todayIST() + 'T00:00:00Z')
  let age = today.getUTCFullYear() - birth.getUTCFullYear()
  const m = today.getUTCMonth() - birth.getUTCMonth()
  if (m < 0 || (m === 0 && today.getUTCDate() < birth.getUTCDate())) age--
  return age < 18
}

export default function FamilyMembers({ onUpdate }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const [addOpen, setAddOpen] = useState(false)
  const [method, setMethod] = useState('new')
  const [newForm, setNewForm] = useState({
    fullName: '',
    dateOfBirth: '',
    gender: '',
    relationship: 'Mother',
    contactPhone: '',
    guardianConfirmed: false,
  })
  const [linkForm, setLinkForm] = useState({
    healthId: '',
    dateOfBirth: '',
    phone: '',
    relationship: 'Mother',
  })

  const [viewing, setViewing] = useState(null)
  const [sharedRecords, setSharedRecords] = useState(null)
  const [recordsDeniedMsg, setRecordsDeniedMsg] = useState('')
  const [editing, setEditing] = useState(null)

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/v1/family-members')
      setData(res)
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load family members.')
    }
  }, [])

  useEffect(() => {
    const initial = setTimeout(() => { load() }, 0)
    const stop = onRefresh(dashboard, load)
    return () => { clearTimeout(initial); stop() }
  }, [load])

  async function submitNew(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await apiRequest('/v1/family-members/new', {
        method: 'POST',
        body: {
          ...newForm,
          contactPhone: newForm.contactPhone.trim() || null,
        },
      })
      setNewForm({ fullName: '', dateOfBirth: '', gender: '', relationship: 'Mother', contactPhone: '', guardianConfirmed: false })
      setAddOpen(false)
      setNotice('Family member added. Their independent Health ID is ready for appointment booking.')
      await load()
      onUpdate?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function submitLink(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const created = await apiRequest('/v1/family-members/link', {
        method: 'POST',
        body: linkForm,
      })
      setLinkForm({ healthId: '', dateOfBirth: '', phone: '', relationship: 'Mother' })
      setAddOpen(false)
      setNotice(
        created.consentStatus === 'PENDING'
          ? 'Link request sent. Booking will unlock as soon as the patient approves it in their account.'
          : 'Existing MADEASI patient linked successfully.'
      )
      await load()
      onUpdate?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const recordRequest=useRef(0)
  const overviewRequest=useRef(0)
  const activeLink=viewing?.medicalAccessAuthorized ? viewing.member.linkId : null
  useEffect(()=>{
    if (!activeLink) return
    const initial=setTimeout(()=>refreshSharedRecords(activeLink),0)
    const stop=onRefresh(dashboard,()=>refreshSharedRecords(activeLink))
    return ()=>{clearTimeout(initial);stop()}
  },[activeLink])

  async function openOverview(member) {
    recordRequest.current++
    const seq=++overviewRequest.current
    setViewing(null)
    setError('')
    setSharedRecords(null)
    setRecordsDeniedMsg('')
    try {
      const overview = await apiRequest(`/v1/family-members/${member.linkId}/overview`)
      if (seq!==overviewRequest.current) return
      setViewing(overview)
    } catch (err) {
      if (err.status === 403) {
        setRecordsDeniedMsg(err.message || 'Confidential health records are private and require patient or guardian consent.')
      } else {
        setError(err.message)
      }
    }
  }

  async function refreshSharedRecords(linkId) {
    const seq=++recordRequest.current
    setError('')
    setRecordsDeniedMsg('')
    try {
      const res = await apiRequest(`/v1/family-members/${linkId}/health-records`)
      if (seq===recordRequest.current) setSharedRecords(res)
    } catch (err) {
      if (seq!==recordRequest.current) return
      setSharedRecords(null)
      if (err.status === 403) {
        setRecordsDeniedMsg(err.message || 'Restricted access: explicit consent is required to view health records.')
      } else {
        setError(err.message)
      }
    }
  }

  async function saveEdit(e) {
    e.preventDefault()
    if (!editing || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const body = editing.editableDemographics
        ? {
            relationship: editing.relationship,
            fullName: editing.fullName,
            dateOfBirth: editing.dateOfBirth,
            gender: editing.gender,
            contactPhone: editing.contactPhone || null,
          }
        : { relationship: editing.relationship }
      await apiRequest(`/v1/family-members/${editing.linkId}`, { method: 'PUT', body })
      setEditing(null)
      setNotice('Family member details updated.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeMember(member) {
    if (!window.confirm(`Remove ${member.fullName} from My Family Members? Their Health ID, past appointments, and medical records will remain intact.`)) {
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/v1/family-members/${member.linkId}`, { method: 'DELETE' })
      if (viewing?.member?.linkId === member.linkId) setViewing(null)
      setNotice('Family member relationship removed. Patient medical records were preserved.')
      await load()
      onUpdate?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function respondIncoming(linkId, approve) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/v1/family-members/${linkId}/respond?approve=${approve}`, { method: 'PATCH' })
      setNotice(approve ? 'Family link approved.' : 'Family link declined.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function toggleMedicalSharing(linkId, grant) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/v1/family-members/${linkId}/medical-access?grant=${grant}`, { method: 'PATCH' })
      setNotice(grant ? 'Shared medical history, prescriptions and lab reports with this family member.' : 'Withdrew medical history sharing consent.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const members = data?.members || []
  const incoming = data?.incomingRequests || []

  return (
    <section id="my-family" aria-label="My Family Members" className={panel + ' mt-5 space-y-5 scroll-mt-24'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#123B70]">
            <Users size={20} className="text-teal-700" />
            My Family Members
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Book appointments for family members under separate Health IDs while keeping every medical record strictly independent.
          </p>
        </div>
        <button
          type="button"
          className={primary + ' inline-flex items-center gap-2 text-xs'}
          onClick={() => { setAddOpen(!addOpen); setError(''); setNotice('') }}
        >
          <UserPlus size={15} />
          {addOpen ? 'Close Form' : '+ Add Family Member'}
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-teal-50 p-3 text-sm font-semibold text-teal-900">{notice}</p>}

      {addOpen && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMethod('new')}
              className={(method === 'new' ? primary : secondary) + ' text-xs'}
            >
              New Family Member (No Account)
            </button>
            <button
              type="button"
              onClick={() => setMethod('existing')}
              className={(method === 'existing' ? primary : secondary) + ' text-xs'}
            >
              Existing MADEASI Patient (By Health ID)
            </button>
          </div>

          {method === 'new' ? (
            <form onSubmit={submitNew} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block text-xs font-semibold text-slate-700">
                Full Name *
                <input
                  className={control}
                  required
                  minLength={2}
                  maxLength={150}
                  value={newForm.fullName}
                  onChange={(e) => setNewForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="Patient full legal name"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Date of Birth *
                <input
                  className={control}
                  type="date"
                  required
                  max={todayIST()}
                  value={newForm.dateOfBirth}
                  onChange={(e) => setNewForm((p) => ({ ...p, dateOfBirth: e.target.value }))}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Gender *
                <select
                  className={control}
                  required
                  value={newForm.gender}
                  onChange={(e) => setNewForm((p) => ({ ...p, gender: e.target.value }))}
                >
                  <option value="">Choose gender</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                  <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Relationship *
                <select
                  className={control}
                  required
                  value={newForm.relationship}
                  onChange={(e) => setNewForm((p) => ({ ...p, relationship: e.target.value }))}
                >
                  {RELATIONSHIPS.map((rel) => <option key={rel} value={rel}>{rel}</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Contact Number (Optional)
                <input
                  className={control}
                  type="tel"
                  maxLength={20}
                  value={newForm.contactPhone}
                  onChange={(e) => setNewForm((p) => ({ ...p, contactPhone: e.target.value }))}
                  placeholder="Patient's mobile number if available"
                />
              </label>
              {isMinorDob(newForm.dateOfBirth) && (
                <label className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                  <input
                    type="checkbox"
                    required
                    checked={newForm.guardianConfirmed}
                    onChange={(e) => setNewForm((p) => ({ ...p, guardianConfirmed: e.target.checked }))}
                  />
                  I confirm I am an authorized parent or legal guardian registering this minor.
                </label>
              )}
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                <button type="submit" disabled={busy} className={primary + ' text-xs'}>
                  {busy ? 'Creating...' : 'Create Family Member Profile'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={submitLink} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs font-semibold text-slate-700">
                Existing Health ID *
                <input
                  className={control}
                  required
                  maxLength={32}
                  value={linkForm.healthId}
                  onChange={(e) => setLinkForm((p) => ({ ...p, healthId: e.target.value }))}
                  placeholder="MID-... or MQ-..."
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Patient Date of Birth *
                <input
                  className={control}
                  type="date"
                  required
                  max={todayIST()}
                  value={linkForm.dateOfBirth}
                  onChange={(e) => setLinkForm((p) => ({ ...p, dateOfBirth: e.target.value }))}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Registered Mobile Number *
                <input
                  className={control}
                  type="tel"
                  required
                  maxLength={20}
                  value={linkForm.phone}
                  onChange={(e) => setLinkForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="10-digit mobile"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Relationship *
                <select
                  className={control}
                  required
                  value={linkForm.relationship}
                  onChange={(e) => setLinkForm((p) => ({ ...p, relationship: e.target.value }))}
                >
                  {RELATIONSHIPS.map((rel) => <option key={rel} value={rel}>{rel}</option>)}
                </select>
              </label>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>Account holders must approve incoming link requests before appointments can be booked.</span>
                <button type="submit" disabled={busy} className={primary + ' text-xs'}>
                  {busy ? 'Sending...' : 'Request Family Link'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {incoming.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <LockKeyhole size={16} />
            Family Access Controls &amp; Link Requests
          </h3>
          {incoming.map((req) => (
            <div key={req.linkId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 text-xs shadow-2xs">
              <div>
                <p className="font-bold text-slate-900">
                  {req.ownerName} · <span className="text-teal-800">{req.relationship}</span>
                </p>
                <p className="text-slate-600">
                  {req.consentStatus === 'PENDING'
                    ? 'Requested to link for appointment booking'
                    : req.shareMedicalHistory
                      ? 'Can book appointments and view your summaries, prescriptions, follow-ups, pending tests and released lab reports'
                      : 'Can book appointments only (Medical records private). Sharing includes visit summaries, prescriptions, follow-ups, pending tests and released lab reports.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {req.consentStatus === 'PENDING' ? (
                  <>
                    <button type="button" disabled={busy} className={primary + ' text-xs py-1.5'} onClick={() => respondIncoming(req.linkId, true)}>
                      Approve Link
                    </button>
                    <button type="button" disabled={busy} className={secondary + ' text-xs py-1.5'} onClick={() => respondIncoming(req.linkId, false)}>
                      Decline
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      className={secondary + ' text-xs py-1.5'}
                      onClick={() => toggleMedicalSharing(req.linkId, !req.shareMedicalHistory)}
                    >
                      {req.shareMedicalHistory ? 'Withdraw Medical Access' : 'Share Medical History'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded-xl border border-red-200 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                      onClick={() => removeMember({ linkId: req.linkId, fullName: req.ownerName })}
                    >
                      Revoke Link
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {!data ? (
        <p role="status" className="text-sm text-slate-500">Loading family members...</p>
      ) : members.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
          No family members added yet. Add a family member to book hospital visits on their behalf without sharing your own medical record.
        </div>
      ) : (
        <div className="space-y-3">
          {members.map((m) => (
            <article key={m.linkId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#123B70] px-2.5 py-0.5 text-xs font-bold text-white">
                    {m.relationship}
                  </span>
                  <h3 className="text-sm font-extrabold text-slate-900">{m.fullName}</h3>
                  {m.consentStatus === 'PENDING' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      <ShieldAlert size={12} /> Awaiting Approval
                    </span>
                  ) : m.identityVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                      <ShieldCheck size={12} /> Verified Patient
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                      Verification Pending at Hospital
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600">
                  Health ID: <strong>{m.healthId}</strong>
                  {m.age != null && ` · ${m.age} yrs`}
                  {m.contactPhone && ` · ${m.contactPhone}`}
                  {` · ${m.upcomingAppointmentsCount} upcoming`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {m.consentStatus === 'GRANTED' && (
                  <>
                    <button
                      type="button"
                      className={secondary + ' inline-flex items-center gap-1 py-1.5'}
                      onClick={() => openOverview(m)}
                    >
                      <Eye size={14} /> View
                    </button>
                    <button
                      type="button"
                      className={secondary + ' inline-flex items-center gap-1 py-1.5'}
                      onClick={() =>
                        setEditing({
                          linkId: m.linkId,
                          relationship: m.relationship,
                          fullName: m.fullName,
                          dateOfBirth: m.dateOfBirth || '',
                          gender: m.gender,
                          contactPhone: m.contactPhone || '',
                          editableDemographics: !m.hasAccount && !m.identityVerified,
                        })
                      }
                    >
                      <Edit3 size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      className={primary + ' inline-flex items-center gap-1 py-1.5'}
                      onClick={() => {
                        setBookingFamilyTarget(m.patientId)
                        navigate('/search')
                      }}
                    >
                      <CalendarPlus size={14} /> Book Appointment
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                  onClick={() => removeMember(m)}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <form onSubmit={saveEdit} className="rounded-2xl border border-[#123B70]/25 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#123B70]">Edit Family Member</h3>
            <button type="button" className="text-xs font-semibold text-slate-500" onClick={() => setEditing(null)}>Close</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Relationship
              <select
                className={control}
                value={editing.relationship}
                onChange={(e) => setEditing((p) => ({ ...p, relationship: e.target.value }))}
              >
                {RELATIONSHIPS.map((rel) => <option key={rel} value={rel}>{rel}</option>)}
              </select>
            </label>
            {editing.editableDemographics ? (
              <>
                <label className="block text-xs font-semibold text-slate-700">
                  Full Name
                  <input className={control} required minLength={2} maxLength={150} value={editing.fullName}
                    onChange={(e) => setEditing((p) => ({ ...p, fullName: e.target.value }))} />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Date of Birth
                  <input className={control} type="date" required max={todayIST()} value={editing.dateOfBirth}
                    onChange={(e) => setEditing((p) => ({ ...p, dateOfBirth: e.target.value }))} />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Gender
                  <select className={control} value={editing.gender}
                    onChange={(e) => setEditing((p) => ({ ...p, gender: e.target.value }))}>
                    <option value="FEMALE">Female</option>
                    <option value="MALE">Male</option>
                    <option value="OTHER">Other</option>
                    <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Contact Number
                  <input className={control} type="tel" maxLength={20} value={editing.contactPhone}
                    onChange={(e) => setEditing((p) => ({ ...p, contactPhone: e.target.value }))} />
                </label>
              </>
            ) : (
              <p className="self-center text-xs text-slate-600">
                Verified patient identity details are locked. Only the relationship label can be updated.
              </p>
            )}
          </div>
          <button type="submit" disabled={busy} className={primary + ' inline-flex items-center gap-1 text-xs'}>
            <Check size={14} /> Save Changes
          </button>
        </form>
      )}

      {viewing && (
        <div className="rounded-2xl border border-teal-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#123B70]">
                {viewing.member.fullName} · {viewing.member.relationship}
              </h3>
              <p className="text-xs text-slate-600">Health ID: {viewing.member.healthId}</p>
            </div>
            <button type="button" className={secondary + ' text-xs'} onClick={() => setViewing(null)}>Close Details</button>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Permitted Appointments</h4>
            {viewing.appointments.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No appointments booked yet.</p>
            ) : (
              <div className="mt-2 space-y-2">
                {viewing.appointments.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">Appointment #{a.id} · {a.doctor_name} ({a.specialization})</p>
                      <p className="text-slate-600">{a.hospital_name} · {a.appointment_date} {a.slot_time ? String(a.slot_time).slice(0, 5) + ' IST' : ''}</p>
                    </div>
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-bold text-teal-800">{String(a.status).replaceAll('_', ' ')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3">
            {viewing.medicalAccessAuthorized ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-teal-800">My Health Records · {viewing.member.fullName}</span>
                  <button type="button" className={secondary + ' text-xs'} onClick={() => refreshSharedRecords(viewing.member.linkId)}>
                    Refresh Health Records
                  </button>
                </div>
                {recordsDeniedMsg && (
                  <p role="alert" className="rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                    {recordsDeniedMsg}
                  </p>
                )}
                {sharedRecords?.member?.linkId===viewing.member.linkId && (
                  <HealthRecordsPanel
                    data={sharedRecords}
                    error=""
                    loading={false}
                    onRefresh={() => refreshSharedRecords(viewing.member.linkId)}
                    familyLinkId={viewing.member.linkId}
                    showProfileLink={false}
                    isFamilyContext
                  />
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-4 text-xs font-medium text-slate-600">
                <LockKeyhole size={14} className="mr-1.5 inline text-slate-500" />
                Confidential medical history, consultation summaries, prescriptions and laboratory reports are private and restricted until explicit patient or guardian consent is granted.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
