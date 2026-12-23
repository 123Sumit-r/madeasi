import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Camera, HeartPulse, LockKeyhole, Pencil, Phone, ShieldPlus, UserRound } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { EmailBadge } from './Verification'
import { ageAt, blood, completion, editPayload, gender } from './profile'

const path = '/v1/patients/me/profile'
const button = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50'
const primary = button + ' bg-[#123B70] text-white hover:bg-[#0f2e57]'
const secondary = button + ' border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
const control = 'mt-1.5 block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-normal text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100'
const phone = { type: 'tel', pattern: String.raw`\+?[0-9]{7,15}`, title: 'Use 7–15 digits with an optional leading +.', maxLength: 16 }
const name = { pattern: String.raw`(?=.*\p{L})[\p{L}\p{M}\p{Zs}.'’\-]+`, title: 'Use letters, spaces, periods, apostrophes or hyphens.', maxLength: 150 }
const notes = { multiline: true, maxLength: 2000 }

function Section({ icon: Icon, title, children, hint }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
    <h2 className="flex items-center gap-3 text-lg font-bold">
      <span className="rounded-xl bg-teal-50 p-2 text-teal-700"><Icon size={20}/></span>{title}
    </h2>
    {hint && <p className="mt-2 text-sm text-slate-600">{hint}</p>}
    <div className="mt-5 grid min-w-0 gap-x-6 gap-y-5 sm:grid-cols-2">{children}</div>
  </section>
}

function unpack({ patient, photo, ...details }) {
  return { ...patient, ...details, bloodGroup: patient.bloodGroup || 'UNKNOWN', photo: photo ? 'data:image/jpeg;base64,' + photo : '' }
}

export default function PatientProfile({ user }) {
  const [saved, setSaved] = useState(null)
  const [draft, setDraft] = useState(null)
  const [photo, setPhoto] = useState()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [now] = useState(() => new Date())

  useEffect(() => {
    let active = true
    apiRequest(path).then(data => {
      if (active) setSaved(unpack(data))
    }).catch(err => {
      if (active) setError(err.status === 404 ? 'No patient profile is linked to your account.' : 'Could not load your profile.')
    })
    return () => { active = false }
  }, [attempt])

  if (!saved) return error ? <div role="alert">{error} <button className={secondary} onClick={() => { setError(''); setAttempt(attempt + 1) }}>Try again</button></div>
    : <p role="status">Loading your profile…</p>

  const values = draft || saved
  const { percent, missing } = completion(values)
  const age = ageAt(values.dateOfBirth, now)
  const picture = photo ?? saved.photo
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

  function changeMode(next) {
    setDraft(next)
    setPhoto(undefined)
    setError('')
    setSuccess(false)
  }

  function field(key, label, { choices, multiline, locked, wide, ...props } = {}) {
    const value = values[key] ?? ''
    const input = { ...props, name: key, value, className: control, onChange: e => setDraft({ ...draft, [key]: e.target.value }) }
    const display = choices?.[value] || value || 'Not provided'
    return <div className={wide ? 'min-w-0 sm:col-span-2' : 'min-w-0'}>
      <label className="block text-sm font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5">{label}{locked && <LockKeyhole aria-label="Read only" size={14}/>}</span>
        {draft && !locked ? choices ? <select {...input}>
          {Object.entries(choices).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
        </select> : multiline ? <textarea rows={3} {...input}/> : <input {...input}/>
          : <span className="mt-1 block whitespace-pre-wrap wrap-anywhere text-base font-medium text-slate-900">{display}</span>}
      </label>
      {key === 'dateOfBirth' && age !== null && <span className="mt-1 block text-sm text-teal-700">Age {age}</span>}
    </div>
  }

  function choosePhoto(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    if (!['image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > 1048576) {
      setError('Choose a JPEG or PNG up to 1 MB.')
      return
    }
    setBusy(true)
    const reader = new FileReader()
    reader.onload = () => setPhoto(reader.result)
    reader.onerror = () => setError('Could not read this photo.')
    reader.onloadend = () => setBusy(false)
    reader.readAsDataURL(file)
  }

  async function save(event) {
    event.preventDefault()
    if (!draft || busy) return
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest(path, { method: 'PUT', body: editPayload(draft, photo) })
      setSaved(unpack(data))
      changeMode(null)
      setSuccess(true)
      window.scrollTo({ top: 0, behavior: 'instant' })
    } catch (err) {
      setError(err.status === 409 ? 'This phone number is unavailable. Try another number.' :
        err.status === 400 ? (err.validationErrors ? 'Check your entries for invalid characters or length.' : err.message)
          : 'Could not save your profile. Your changes are still here. Please try again.')
    } finally { setBusy(false) }
  }

  return <form onSubmit={save} autoComplete="off" className="space-y-5">
    <Link to="/dashboard/patient" className="inline-flex items-center gap-2 text-sm font-bold hover:underline"><ArrowLeft size={16}/>Patient dashboard</Link>
    <header className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-4 bg-gradient-to-r from-[#123B70] to-[#0D9488] p-5 text-white sm:p-7">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/60 bg-white/15 text-2xl font-bold">
          {picture ? <img className="h-full w-full object-cover" alt="Patient profile" src={picture}/> :
            saved.fullName.split(/\s+/).slice(0, 2).map(part => part[0]).join('')}
        </div>
        <div className="min-w-0 flex-1 basis-44">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-100">Patient profile</p>
          <h1 className="mt-1 wrap-anywhere text-2xl font-extrabold">{saved.fullName}</h1>
          <p className="mt-1 wrap-anywhere text-sm">MADEASI Health ID · {saved.madeasiHealthId}</p>
          <EmailBadge user={user}/>
        </div>
        {!draft && <button type="button" className={secondary} onClick={() => changeMode(saved)}><Pencil size={16}/>Edit profile</button>}
      </div>
      {draft && <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-7">
        <label className={secondary + ' relative cursor-pointer focus-within:ring-2 focus-within:ring-teal-600'}>
          <Camera size={17}/>{picture ? 'Change photo' : 'Upload photo'}
          <input className="sr-only" aria-label="Profile photo" type="file" accept="image/png,image/jpeg" disabled={busy} onChange={choosePhoto}/>
        </label>
        {picture && <button type="button" className="text-sm font-semibold text-red-700" disabled={busy} onClick={() => { setPhoto(''); setError('') }}>Remove photo</button>}
        <span className="text-xs text-slate-600">JPEG or PNG · Up to 1 MB</span>
      </div>}
      <div className="p-5 sm:px-7">
        <div className="flex justify-between text-sm font-bold"><span>Profile completion</span><span className="text-teal-700">{percent}%</span></div>
        <div role="progressbar" aria-label="Profile completion" aria-valuenow={percent} className="my-2 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-teal-600" style={{ width: percent + '%' }}/>
        </div>
        <p className="text-sm text-slate-600">{missing.length ? 'Needed for completion — ' + missing.join(', ') : 'All required information is complete.'}</p>
      </div>
    </header>

    {success && <p role="status" className="rounded-xl bg-teal-50 p-4 text-sm font-semibold text-teal-800">Profile saved successfully.</p>}
    <fieldset disabled={busy} className="min-w-0 space-y-5">
      <Section icon={UserRound} title="Personal information">
        {field('fullName', 'Full name', { ...name, required: true })}
        {field('dateOfBirth', 'Date of birth', { type: 'date', max: today, required: true })}
        {field('gender', 'Gender', { choices: gender, required: true })}
        {field('bloodGroup', 'Blood group', { choices: blood })}
      </Section>
      <Section icon={Phone} title="Contact information">
        {field('phone', 'Phone number', { ...phone, required: true })}
        {field('email', 'Registered email', { locked: true })}
        {field('address', 'Address', { multiline: true, wide: true, maxLength: 500 })}
      </Section>
      <Section icon={ShieldPlus} title="Emergency contact">
        {field('emergencyContactName', 'Contact name', name)}
        {field('emergencyRelationship', 'Relationship', { ...name, maxLength: 80 })}
        {field('emergencyContactPhone', 'Emergency phone', phone)}
      </Section>
      <Section icon={HeartPulse} title="Medical information" hint="Optional and self-reported. Your treating doctor can see these details during a consultation.">
        {field('chronicConditions', 'Existing medical conditions', notes)}
        {field('allergiesSummary', 'Known allergies', notes)}
        {field('previousSurgeries', 'Previous surgeries', notes)}
        {field('familyHistory', 'Family medical history', notes)}
        {field('currentMedications', 'Current medications', { ...notes, wide: true })}
      </Section>
    </fieldset>
    {draft && <div className="sticky bottom-2 z-10 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
      {error && <p role="alert" className="mb-2 text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className={secondary} disabled={busy} onClick={() => changeMode(null)}>Cancel</button>
        <button type="submit" disabled={busy} className={primary}>{busy ? 'Working…' : 'Save changes'}</button>
      </div>
    </div>}
  </form>
}
