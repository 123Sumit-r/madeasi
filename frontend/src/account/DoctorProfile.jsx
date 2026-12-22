import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, LockKeyhole, Stethoscope } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { completion, control, panel, primary, secondary, visitNames } from './doctor'
import DoctorCalendar from './DoctorCalendar'

const path = '/v1/doctors/me/profile'

export function Portrait({ profile, photo }) {
  const src = photo ?? (profile.details.photo && 'data:image/jpeg;base64,' + profile.details.photo)
  return src ? <img className="size-20 shrink-0 rounded-2xl object-cover" src={src} alt={profile.fullName}/>
    : <span className="rounded-2xl bg-teal-50 p-5 text-teal-700"><Stethoscope size={32}/></span>
}

function Credentials({ profile: p }) {
  return <div className="space-y-1 wrap-anywhere text-sm text-slate-600">
    <p className="font-semibold text-teal-700">{p.specialization} · {p.department}</p>
    <p>{p.qualification} · {p.experienceYears} years of experience</p>
    <p>{p.hospital} · Registration {p.medicalLicenseNo}</p>
  </div>
}

export function ProfessionalCard({ profile: p, children }) {
  return <div className="space-y-2 rounded-2xl bg-slate-50 p-4 text-sm wrap-anywhere text-slate-700">
    <div className="flex flex-wrap items-center gap-3">
      <Portrait profile={p}/>
      <div className="min-w-0 flex-1"><h3 className="font-bold text-[#123B70]">{p.fullName}</h3>
        {children}
        <Credentials profile={p}/></div>
    </div>
    {p.details.biography && <p className="whitespace-pre-wrap">{p.details.biography}</p>}
    {p.conditions && <p><strong>Conditions treated</strong> · {p.conditions}</p>}
    {p.details.languages && <p>Languages · {p.details.languages}</p>}
    <p className="font-semibold">Consultation ₹{p.consultationFee} {p.duration && <span> / {p.duration} min</span>}
      {p.types.includes('EMERGENCY_PRIORITY') && <span> · Emergency priority fee ₹{p.emergencyPriorityFee}</span>}</p>
  </div>
}

export default function DoctorProfile() {
  const [profile, setProfile] = useState(null)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    apiRequest(path).then(p => { if (active) setProfile(p) })
      .catch(e => { if (active) setError(e.status === 403 ? 'Profile and calendar access requires an active hospital and professional approval.' : e.status === 404 ? 'No doctor profile linked to this account.' : 'Could not load profile.') })
    return () => { active = false }
  }, [retry])

  function edit(next) {
    setDraft(next)
    setSuccess(false)
    setError('')
  }

  function choosePhoto(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > 1048576)
      return setError('Choose a JPEG or PNG up to 1 MB.')
    setBusy(true)
    const reader = new FileReader()
    reader.onload = () => edit({ ...draft, photo: reader.result })
    reader.onerror = () => setError('Could not read this photo.')
    reader.onloadend = () => setBusy(false)
    reader.readAsDataURL(file)
  }

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const updated = await apiRequest(path, { method: 'PUT', body: {
        ...draft, biography: draft.biography.trim(), languages: draft.languages.trim(),
      } })
      setProfile(updated)
      edit(null)
      setSuccess(true)
    } catch (err) {
      setError(err.validationErrors ? 'Check field lengths and enter a valid fee.' : err.message)
    } finally { setBusy(false) }
  }

  if (!profile) return error ? <div role="alert">{error} <Link className="mr-3 font-bold underline" to="/dashboard/doctor">Check application</Link> <button className={secondary}
    onClick={() => { setError(''); setRetry(retry + 1) }}>Retry</button></div> : <p role="status">Loading doctor profile…</p>
  const p = profile
  const percent = completion(p)
  const input = key => ({ name: key, className: control, value: draft[key],
    onChange: e => setDraft({ ...draft, [key]: e.target.value }) })
  return <div className="space-y-6">
    <section className={panel + ' space-y-5 wrap-anywhere'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Professional profile</h1>
        {!draft && <button className={primary} onClick={() => edit({ biography: p.details.biography || '',
          languages: p.details.languages || '', consultationFee: p.consultationFee })}>Edit profile</button>}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Portrait profile={p} photo={draft?.photo}/>
        <div className="min-w-0 flex-1"><h2 className="text-lg font-bold">{p.fullName}</h2><Credentials profile={p}/></div>
      </div>
      <p className="flex items-center gap-2 text-xs text-slate-500"><LockKeyhole size={16}/>
        Contact your administrator to update your registered name, credentials, hospital or emergency fee (₹{p.emergencyPriorityFee}).</p>
      <div className="flex items-center gap-3 font-semibold">
        <progress className="h-2 min-w-0 flex-1 accent-teal-600" aria-label="Profile completion" value={percent} max="100"/>
        {percent}% complete
      </div>
      {draft ? <form onSubmit={save}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 font-semibold sm:grid-cols-2">
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <label className={secondary + ' inline-flex cursor-pointer items-center gap-2 focus-within:ring-2'}>
              <Camera size={16}/> Choose photo<input type="file" className="sr-only" accept="image/jpeg,image/png" onChange={choosePhoto}/>
            </label>
            {(draft.photo ?? p.details.photo) && <button type="button" className={secondary}
              onClick={() => edit({ ...draft, photo: '' })}>Remove photo</button>}
            <span className="text-xs font-normal text-slate-600">JPEG or PNG up to 1 MB</span>
          </div>
          <label>Languages spoken<input {...input('languages')} maxLength={250}/></label>
          <label>Consultation fee (₹)<input {...input('consultationFee')} type="number" required min="0" max="99999999.99" step="0.01"/></label>
          <label className="sm:col-span-2">Professional biography<textarea {...input('biography')} rows="4" maxLength={2000}/></label>
          <p className="sm:col-span-2 text-xs text-slate-600">Patients can see these details and your photo. Leave out personal contact information.</p>
          <div className="flex gap-2 sm:col-span-2">
            <button className={primary}>{busy ? 'Please wait…' : 'Save changes'}</button>
            <button type="button" className={secondary} onClick={() => edit(null)}>Cancel</button>
          </div>
        </fieldset>
      </form> : <div className="space-y-2 text-slate-700">
        <p><strong>Consultation ₹{p.consultationFee} {p.duration && <span> / {p.duration} min</span>}</strong> · {p.types.map(t => visitNames[t]).join(' · ')}</p>
        <p>Languages · {p.details.languages || 'Add the languages you speak'}</p>
        <p className="whitespace-pre-wrap">{p.details.biography || 'Add a short introduction for patients.'}</p>
      </div>}
      {success && <p role="status" className="text-teal-700">Profile saved successfully.</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
    <DoctorCalendar onSaved={types => setProfile(prev => ({ ...prev, types }))}/>
  </div>
}
