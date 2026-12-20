import PasswordInput from './PasswordInput'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { useAuth } from '../context/useAuth'
import { guidance, passwordIssue } from './policy'

export const actionStyle = 'mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#123b70] px-4 py-3 font-bold text-white hover:bg-[#092d50] disabled:opacity-60'
const inputStyle = 'mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 pr-12 font-normal text-slate-900 focus:outline-teal-700'

export function AccountCard({ title, children, complete = false, signOut = false }) {
  const {logout}=useAuth()
  return <main className="grid min-h-[90vh] place-items-center bg-slate-50 px-4 py-10 text-[#123b70]">
    <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
      <Link to="/" className="inline-flex items-center gap-2 text-lg font-black tracking-tight"><ShieldCheck className="text-teal-700" />MADEASI</Link>
      <div className="mt-8 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">{complete ? <CheckCircle2 /> : <KeyRound />}</div>
      <h1 className="mb-3 mt-5 text-2xl font-bold">{title}</h1>
      <div className="space-y-4 text-sm leading-6 text-slate-600">{children}</div>
      <Link className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal-700 hover:underline" onClick={signOut?logout:undefined} to="/login"><ArrowLeft size={16}/>Back to login</Link>
    </section>
  </main>
}

function SecretInput({ label, name }) {
  return <div className="mt-4">
    <label htmlFor={name} className="font-semibold text-[#123b70]">{label}</label>
    <div className="relative">
      <PasswordInput label={label.toLowerCase()} id={name} name={name} required autoComplete="new-password" className={inputStyle}/>
    </div>
  </div>
}

export function Recovery({reset=false, token=''}) {
  const {logout}=useAuth()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [done,setDone]=useState(false)
  const [invalid,setInvalid]=useState(reset&&!token)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form=Object.fromEntries(new FormData(event.currentTarget))
    if (reset) {
      const issue=passwordIssue(form.newPassword, form.confirmPassword)
      if (issue) {setError(issue); return}
    }
    setBusy(true)
    setError('')
    try {
      await apiRequest('/v1/auth/'+(reset?'reset-password':'forgot-password'),{
        method:'POST',skipAuth:true,body:reset?{...form,token}:form,
      })
      if(reset) logout()
      setDone(true)
    } catch (e) {
      if (e.status===429) setError('Too many attempts. Please wait 15 minutes and try again.')
      else if(reset && e.status===400 && /invalid or expired/i.test(e.message || '')) setInvalid(true)
      else if(e.status===400) setError(reset?'Choose a different, less common passphrase. '+guidance:'Enter a valid email address.')
      else setError('Unable to continue. Please try again later.')
    } finally {setBusy(false)}
  }
  if (invalid) return <AccountCard title="Invalid or expired link">
    <p role="alert">{token
      ? 'This link has expired, was replaced, or belongs to an earlier message. If Gmail grouped reset emails into one thread, expand the newest message at the bottom and use its link.'
      : 'The reset code is missing or incomplete. Refreshing the page clears it. Reopen the full link from the newest email on the computer running MADEASI.'}</p>
    <p>Reset links last 15 minutes from the time of the request. Never share a link.</p>
    <Link className={actionStyle} to="/forgot-password">Request a new link</Link>
  </AccountCard>
  if (done) return <AccountCard complete title={reset?'Password changed':'Check your inbox'}>
    <p role="status">{reset?'Your earlier sessions are signed out. Log in with your new password.':'If an eligible account exists for this email address, password reset instructions will be sent.'}</p>
    {!reset&&<p>Open the newest reset email (at the bottom if Gmail groups messages into a thread) on the computer running MADEASI. The link is single-use and expires 15 minutes after your request.</p>}
  </AccountCard>
  return <AccountCard title={reset?'Choose a new password':'Forgot your password?'}>
    <p>{reset?guidance:'Enter your registered email address to request a reset link.'}</p>
    {reset&&<p>Submit within 15 minutes of your request using the newest message in your inbox. If you refresh this page, reopen the original link from that newest email.</p>}
    <form onSubmit={submit}>
      {reset?<><SecretInput name="newPassword" label="New password"/><SecretInput name="confirmPassword" label="Confirm password"/></>:
        <label className="block font-semibold text-[#123b70]">Email address<input required autoComplete="email" type="email" name="email" maxLength={255} className={inputStyle}/></label>}
      {error&&<p role="alert" className="mt-3 text-red-700">{error}</p>}
      <button className={actionStyle} disabled={busy}>{busy?<><Loader2 className="animate-spin" size={18}/>Please wait…</>:reset?'Reset password':'Send reset link'}</button>
    </form>
  </AccountCard>
}
