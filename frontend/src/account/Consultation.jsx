import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, ClipboardCheck, FileHeart, HeartPulse, LockKeyhole, Stethoscope } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { dashboard, onRefresh } from '../services/live'
import { primary, secondary, control, panel, shift, todayIST } from './doctor'
import { Timeline } from './MedicalHistory'
import { PrescriptionForm } from './Prescriptions'
import { previewPlan, readPlan } from './prescription'
import { buildNote, measurements, sharingLabel, visitPath } from './medical'

import { LabOrders, ReportFollowUp } from './LabOrders'
import { labOrder } from './lab'
import { LabRecords } from './LabRecords'

const title = 'text-base font-bold text-[#123B70]'
const grid = 'grid gap-4 sm:grid-cols-2'
const errorStyle = 'rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800'

function failure(e) {
  if (e.validationErrors) {
    return Object.entries(e.validationErrors).map(([key, value]) => `${key} ${value}`).join(' · ')
  }
  return e.status === 403 ? 'Access denied. Check your hospital assignment and verification status.' : e.message
}

function AuthorizedHistory({ url, initial }) {
  const [open, setOpen] = useState(false)
  const [access, setAccess] = useState(initial)
  const [records, setRecords] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const status = sharingLabel(access)

  useEffect(() => {
    let sequence = 0
    const check = async () => {
      const current = ++sequence
      try {
        const result = await apiRequest(url + '/access')
        if (current !== sequence) return
        setAccess(result)
        setError('')
        if (sharingLabel(result) !== 'GRANTED') setRecords(null)
      } catch {
        if (current === sequence) {
          setRecords(null)
          setAccess({})
        }
      }
    }
    const stop = onRefresh(dashboard, check)
    return () => { sequence++; stop() }
  }, [url])

  useEffect(() => {
    if (access.access !== 'GRANTED') return
    const timer = setTimeout(() => {
      setRecords(null)
      setAccess({ access: 'EXPIRED' })
    }, Math.max(0, Date.parse(access.expires_at) - Date.now()))
    return () => clearTimeout(timer)
  }, [access])

  async function loadOrRequest() {
    setBusy(true)
    setError('')
    try {
      if (status === 'GRANTED') {
        setLoading(true)
        const list = await apiRequest(url + '/history')
        setRecords(list)
        setOpen(true)
      } else {
        await apiRequest(url + '/request', { method: 'POST' })
        setAccess((prev) => ({ ...prev, access: 'REQUESTED' }))
      }
    } catch (e) {
      setError(failure(e))
    } finally {
      setLoading(false)
      setBusy(false)
    }
  }

  const badgeText = {
    NOT_REQUESTED: 'Authorization required',
    REQUESTED: 'Waiting for consent',
    REVOKED: 'Access withdrawn',
    EXPIRED: 'Access expired',
    GRANTED: 'Authorized',
  }[status] || 'Unavailable'

  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-[#123B70]">
          <LockKeyhole size={17} className="text-teal-700" />
          <span>Authorized Medical History</span>
          <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            status === 'GRANTED' ? 'bg-teal-100 text-teal-900' : 'bg-slate-200 text-slate-700'
          }`}>
            {badgeText}
          </span>
        </div>
        <span className="text-xs font-semibold text-teal-800">{open ? 'Hide' : 'Open when needed'}</span>
      </summary>

      <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 text-sm">
        {initial.accountless && status !== 'GRANTED' ? (
          <p className="text-slate-600">
            For walk-in patients without a MADEASI account, reception records in-person consent if they choose to share previous visits and lab records at this hospital.
          </p>
        ) : (
          <p className="text-slate-600">
            {{
              NOT_REQUESTED: 'Request patient authorization if previous visits or lab reports from MADEASI are needed for this checkup.',
              REQUESTED: 'Consent request sent to the patient. Access opens automatically once approved.',
              REVOKED: 'The patient withdrew medical history access for this consultation.',
              EXPIRED: 'Temporary history access expired.',
              GRANTED: 'Authorized for this active consultation.',
            }[status]}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(status === 'GRANTED' || (!initial.accountless && status === 'NOT_REQUESTED')) && (
            <button type="button" disabled={busy} className={secondary} onClick={loadOrRequest}>
              {status === 'GRANTED' ? 'Load Authorized History' : 'Request History Access'}
            </button>
          )}
          <button
            type="button"
            className="px-2 py-1 text-xs font-bold text-teal-800 hover:underline"
            onClick={async () => {
              const latest = await apiRequest(url + '/access')
              setAccess(latest)
            }}
          >
            Refresh status
          </button>
        </div>

        {loading && <p role="status" className="text-slate-500">Loading authorized records…</p>}
        {error && <p role="alert" className={errorStyle}>{error}</p>}
        {status==='GRANTED' && <LabRecords visit={url.split('/').at(-1)}/>}
        {records && status === 'GRANTED' && (
          records.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-slate-600">
              No previous medical history available.
            </p>
          ) : (
            <Timeline records={records} />
          )
        )}
      </div>
    </details>
  )
}

function ClinicalWorkspace({ url, chart, onComplete, children }) {
  const draft = chart.draft || {}
  const plan=draft.diagnostics
  const [tests,setTests]=useState(plan?.tests || [])
  const [review,setReview]=useState(Boolean(plan?.required?.length))
  const [revision, setRevision] = useState(chart.revision)
  const [followUpRequired, setFollowUpRequired] = useState(
    Boolean(draft.followUpRequired || draft.followUpDate || draft.followUpDays || draft.followUpReason)
  )
  const [followUpDays, setFollowUpDays] = useState(draft.followUpDays ?? '')
  const [followUpDate, setFollowUpDate] = useState(draft.followUpDate || '')
  const [followUpReason, setFollowUpReason] = useState(draft.followUpReason || draft.followUp || '')
  const [error, setError] = useState('')
  const [savedNotice, setSavedNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty,setDirty] = useState(false)
  function edited() {
    setSavedNotice('')
    setDirty(true)
  }
  useEffect(()=>{
    if (!dirty) return
    function warn(event) {
      event.preventDefault()
      event.returnValue=true
    }
    function leaving(event) {
      const link=event.target.closest?.('a[href]')
      if (!link || link.target==='_blank' || link.download || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (link.origin===location.origin && link.pathname===location.pathname && link.search===location.search) return
      if (!window.confirm('Leave this consultation and discard unsaved edits? Choose Cancel to save a draft first.')) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload',warn)
    document.addEventListener('click',leaving,true)
    return ()=>{
      window.removeEventListener('beforeunload',warn)
      document.removeEventListener('click',leaving,true)
    }
  },[dirty])

  function buildPayload(form, completing) {
    const details = buildNote(form)
    const complaintValue = (chart.chief_complaint || details.symptoms || 'Outpatient checkup').trim()
    details.complaint = complaintValue
    if (!details.treatment) {
      details.treatment = (details.advice || details.diagnosis || 'Clinical advice provided').trim()
    }
    details.prescription = readPlan(form)
    details.diagnostics=labOrder(form,tests,review)
    details.interpretation=form.get('interpretation') || null
    details.followUpRequired = followUpRequired
    if (followUpRequired) {
      const daysNum = followUpDays !== '' ? Number(followUpDays) : null
      details.followUpDays = daysNum
      details.followUpDate = followUpDate || (daysNum ? shift(todayIST(), daysNum) : null)
      details.followUpReason = followUpReason.trim() || null
      details.followUp = details.followUpReason || details.followUp || null
    } else {
      details.followUpDays = null
      details.followUpDate = null
      details.followUpReason = null
      details.followUp = null
    }
    if (completing) {
      if (!details.diagnosis || !details.diagnosis.trim()) {
        throw Error('Enter a diagnosis before completing this consultation.')
      }
      if (details.followUpRequired && !details.followUpDate) {
        throw Error('Enter recommended follow-up days or a target follow-up date.')
      }
      if (details.prescription) {
        previewPlan(details.prescription, details)
      }
    }
    return details
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    const action = e.nativeEvent.submitter?.value || 'save'
    const completing = action === 'complete'
    const form = new FormData(e.currentTarget)

    setError('')
    setSavedNotice('')
    setBusy(true)
    try {
      const payload = buildPayload(form, completing)
      const nextRev = await apiRequest(url + '/draft?revision=' + revision, {
        method: 'PUT',
        body: payload,
      })
      setRevision(nextRev)
      setDirty(false)
      if (!completing) {
        setSavedNotice('Draft saved.')
        return
      }
      await apiRequest(url + '/complete?revision=' + nextRev, { method: 'POST' })
      onComplete()
    } catch (err) {
      setError(failure(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form id="visit-editor" onSubmit={handleSubmit} onChange={edited}
      onClickCapture={event=>{if(event.target.closest('button[type="button"]')) edited()}} className="space-y-5">
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <div className={grid}>
          <label className="block min-w-0 font-semibold text-slate-800">
            Symptoms
            <textarea
              className={control}
              name="symptoms"
              defaultValue={draft.symptoms || ''}
              maxLength={2000}
              rows={3}
              placeholder="Patient symptoms reported during checkup..."
            />
          </label>
          <label className="block min-w-0 font-semibold text-slate-800">
            Examination Findings
            <textarea
              className={control}
              name="observations"
              defaultValue={draft.observations || ''}
              maxLength={2000}
              rows={3}
              placeholder="Physical exam and clinical findings..."
            />
          </label>
        </div>

        <details className="rounded-xl bg-slate-50 p-3.5">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-[#123B70]">
            <HeartPulse size={17} className="text-teal-700" />
            Vital Signs (Optional)
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Object.entries(measurements).map(([key, [label, unit, min, max, step]]) => (
              <label key={key} className="min-w-0 text-xs font-bold text-slate-700">
                {label} ({unit})
                <input
                  type="number"
                  name={key}
                  defaultValue={draft[key] ?? ''}
                  min={min}
                  max={max}
                  step={step}
                  className={control}
                />
              </label>
            ))}
          </div>
        </details>

        <div>
          <label className="block min-w-0 font-semibold text-slate-800">
            Diagnosis *
            <textarea
              className={control}
              name="diagnosis"
              required
              defaultValue={draft.diagnosis || ''}
              maxLength={2000}
              rows={2}
              placeholder="Primary clinical diagnosis or impression..."
            />
          </label>
        </div>

        {chart.follow_up_context && <label className="block font-semibold">Clinical Interpretation
          <textarea className={control} maxLength={2000} name="interpretation" defaultValue={draft.interpretation || ''}/>
        </label>}
        <PrescriptionForm initial={draft.prescription} visit={chart.prescriber} />
        <LabOrders tests={tests} setTests={list=>{setTests(list); if(!list.length)setReview(false)}} catalog={chart.catalog || []} plan={plan}/>

        <div>
          <label className="block min-w-0 font-semibold text-slate-800">
            Medical Advice &amp; Treatment Plan
            <textarea
              className={control}
              name="advice"
              defaultValue={draft.advice || draft.treatment || ''}
              maxLength={2000}
              rows={3}
              placeholder="Care instructions, precautions, and treatment advice..."
            />
          </label>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#123B70]">Follow-up Recommendation (Optional)</span>
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="followUpRequiredToggle"
                  checked={!followUpRequired && !review}
                  onChange={() => {setReview(false);setFollowUpRequired(false)}}
                />
                No follow-up
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="followUpRequiredToggle"
                  checked={followUpRequired}
                  onChange={() => {
                    setReview(false)
                    setFollowUpRequired(true)
                    if (!followUpDays && !followUpDate) {
                      setFollowUpDays('7')
                      setFollowUpDate(shift(todayIST(), 7))
                    }
                  }}
                />
                Follow-up required (Yes) · Specific date
              </label>
              {!!tests.length && <label className="inline-flex items-center gap-1.5"><input type="radio" name="followUpRequiredToggle" checked={review} onChange={()=>{setReview(true);setFollowUpRequired(false)}}/>After lab reports available</label>}
            </div>
          </div>

          {review && <ReportFollowUp catalog={chart.catalog || []} tests={tests} plan={plan}/>}
          {followUpRequired && (
            <div className="grid gap-3 pt-1 sm:grid-cols-[10rem_13rem_1fr]">
              <label className="block min-w-0 text-xs font-semibold text-slate-800">
                Recommended after (days)
                <input
                  type="number"
                  min="1"
                  max="3650"
                  value={followUpDays}
                  onChange={(e) => {
                    const val = e.target.value
                    setFollowUpDays(val)
                    const n = Number(val)
                    if (n >= 1 && n <= 3650) {
                      setFollowUpDate(shift(todayIST(), n))
                    }
                  }}
                  placeholder="e.g. 7"
                  className={control}
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-slate-800">
                Recommended Follow-up Date
                <input
                  type="date"
                  name="followUpDate"
                  value={followUpDate}
                  min={todayIST()}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className={control}
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-slate-800">
                Follow-up Reason / Instructions
                <input
                  type="text"
                  name="followUp"
                  value={followUpReason}
                  maxLength={500}
                  onChange={(e) => setFollowUpReason(e.target.value)}
                  placeholder="e.g. Review blood pressure and treatment response"
                  className={control}
                />
              </label>
            </div>
          )}
        </div>

        <details className="rounded-xl border border-slate-200 p-3.5">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">
            Private Doctor Notes (Optional)
          </summary>
          <div className="mt-3 space-y-4">
            <label className="block font-semibold text-slate-800">
              Private Clinical Notes (Excluded from patient summary)
              <textarea
                className={control}
                name="privateNotes"
                defaultValue={draft.privateNotes || ''}
                maxLength={2000}
                rows={2}
              />
            </label>
            {children && <div className="border-t border-slate-200 pt-3">{children}</div>}
          </div>
        </details>

        {error && <p className={errorStyle} role="alert">{error}</p>}
        {dirty && <p role="status" className="font-semibold text-amber-900">Unsaved changes · Save Draft before leaving this consultation.</p>}
        {savedNotice && (
          <p role="status" className="flex items-center gap-1.5 text-sm font-bold text-teal-800">
            <CheckCircle2 size={16} /> {savedNotice}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <button type="submit" value="save" formNoValidate className={secondary}>
            Save Draft
          </button>
          <button
            type="submit"
            value="complete"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
          >
            <ClipboardCheck size={18} />
            {busy ? 'Saving…' : 'Complete Consultation'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

export function Consultation({ id, onComplete, children }) {
  const url = visitPath + id
  const [chart, setChart] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest(url)
      .then((data) => { if (active) setChart(data) })
      .catch((e) => { if (active) setError(failure(e)) })
    return () => { active = false }
  }, [url])

  const hasAllergies = Boolean(chart?.allergies_summary && chart.allergies_summary.trim())
  const hasConditions = Boolean(chart?.chronic_conditions && chart.chronic_conditions.trim())
  const hasMeds = Boolean(chart?.current_medications && chart.current_medications.trim())

  return (
    <section id="consultation" className={panel + ' scroll-mt-20 space-y-5 wrap-anywhere text-slate-700'}>
      {error ? (
        <p role="alert" className={errorStyle}>{error}</p>
      ) : !chart ? (
        <div role="status" className="py-10 text-center text-sm text-slate-600">
          Loading assigned patient checkup...
        </div>
      ) : (
        <>
          {/* Essential Current Patient Card */}
          <div className="rounded-2xl bg-gradient-to-r from-[#123B70] to-teal-700 p-5 text-white shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-100">
                  <Stethoscope size={15} />
                  <span>Current Patient</span>
                  {chart.queue_token && (
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-white">
                      {chart.queue_token}
                    </span>
                  )}
                  {chart.booking_source && (
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-teal-50">
                      {chart.booking_source === 'WALK_IN' ? 'Walk-in' : 'Online'}
                    </span>
                  )}
                  {(chart.visit_type === 'FOLLOW_UP' || chart.follow_up_context) && (
                    <span className="rounded-full bg-amber-300/25 px-2.5 py-0.5 text-amber-100 ring-1 ring-amber-200/50">
                      Follow-up Visit
                    </span>
                  )}
                </div>
                <h2 className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold">
                  {chart.full_name} · {chart.age ?? '—'} years
                </h2>
                <p className="mt-1 text-sm text-teal-50">
                  Health ID: <strong>{chart.madeasi_health_id || chart.hospital_patient_id || '—'}</strong> · {chart.gender || '—'}
                  {chart.blood_group && chart.blood_group !== 'UNKNOWN' ? ` · Blood Group ${chart.blood_group}` : ''}
                </p>
                {chart.follow_up_context && (
                  <p className="mt-2 rounded-xl bg-white/15 px-3 py-2 text-xs text-teal-50">
                    <strong>Previous Consultation #{chart.follow_up_context.original_appointment_id}</strong> ({chart.follow_up_context.previous_visit_date}) · Follow-up reason: {chart.follow_up_context.reason}
                  </p>
                )}
              </div>
              <div className="rounded-xl bg-white/10 px-4 py-2.5 text-xs sm:text-right">
                <span className="block font-semibold text-teal-100">Reason for Visit</span>
                <strong className="mt-0.5 block text-sm text-white">
                  {chart.chief_complaint || 'General outpatient checkup'}
                </strong>
              </div>
            </div>

            <div className="mt-4 grid gap-3 border-t border-white/15 pt-4 text-xs sm:grid-cols-3">
              <div className={`rounded-xl p-3 ${hasAllergies ? 'bg-amber-400/20 ring-1 ring-amber-200/60' : 'bg-white/10'}`}>
                <span className="flex items-center gap-1 font-semibold text-teal-100">
                  {hasAllergies && <AlertCircle size={13} />}
                  Known Allergies
                </span>
                <p className="mt-1 font-semibold text-white">
                  {hasAllergies ? chart.allergies_summary : 'None reported'}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 p-3">
                <span className="flex items-center gap-1 font-semibold text-teal-100">
                  <FileHeart size={13} />
                  Medical Conditions
                </span>
                <p className="mt-1 font-semibold text-white">
                  {hasConditions ? chart.chronic_conditions : 'None reported'}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 p-3">
                <span className="font-semibold text-teal-100">Current Medications</span>
                <p className="mt-1 font-semibold text-white">
                  {hasMeds ? chart.current_medications : 'None reported'}
                </p>
              </div>
            </div>
          </div>

          <AuthorizedHistory url={url} initial={chart} />

          <div>
            <h3 className={title + ' mb-3'}>Clinical Consultation</h3>
            <ClinicalWorkspace url={url} chart={chart} onComplete={onComplete}>
              {children}
            </ClinicalWorkspace>
          </div>
        </>
      )}
    </section>
  )
}

export function Amendment({ visit }) {
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (!window.confirm('Append this correction to the patient summary? The original record will remain unchanged.')) return
    const body = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError('')
    try {
      await apiRequest(visitPath + visit.id + '/amendments', { method: 'POST', body })
      setDone(true)
    } catch (err) {
      setError(failure(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="w-full">
      <summary className="cursor-pointer font-bold text-teal-800">Amend record</summary>
      {done ? (
        <p role="status">Correction appended to the original record.</p>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <p>Appointment #{visit.id} · Patient #{visit.patientId}. Both entries will be visible to the patient.</p>
          <label className="block">Reason for correction<input name="reason" required maxLength={500} className={control} /></label>
          <label className="block">Correction<textarea name="correction" required maxLength={2000} className={control} /></label>
          <button className={primary} disabled={busy}>Append correction</button>
          {error && <p role="alert" className={errorStyle}>{error}</p>}
        </form>
      )}
    </details>
  )
}
