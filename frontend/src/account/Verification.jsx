import PasswordInput from './PasswordInput'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Loader2, MailCheck } from 'lucide-react'
import { AccountCard, actionStyle } from './Recovery'
import { useAuth } from '../context/useAuth'
import { apiRequest } from '../services/apiClient'
import { emailLabel } from './policy'
import { beta } from '../beta/config'

// Only a successful server confirmation sets this presentation hint. A fresh
// login still determines both role and permissions.
function verifiedDoctorLogin(logout,navigate){
  logout()
  navigate('/login',{replace:true,state:{doctorEmailVerified:true}})
}

export function EmailBadge({user}) {
  return <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
    <MailCheck size={14}/>{emailLabel(user)}
  </span>
}

export function Pending() {
  const { user, logout, refreshUser }=useAuth()
  const navigate=useNavigate()
  const [seconds,setSeconds]=useState(0)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    if (!seconds) return
    const id=setTimeout(()=>setSeconds(seconds-1),1000)
    return ()=>clearTimeout(id)
  },[seconds])
  if(user?.emailVerified)return <Navigate to="/email-verified" replace/>
  async function resend(){
    setBusy(true)
    setMessage('')
    try {
      await apiRequest('/v1/auth/resend-verification',{method:'POST',skipAuth:true,body:{email:user.email}})
      setMessage('If eligible, check your inbox for a new link. Only the newest link works.')
      setSeconds(60)
    } catch(e){
      if(e.status===429)setSeconds(900)
      setMessage(e.status===429?'Too many requests. Wait before trying again.':'Delivery request failed. Please try again.')
    } finally {setBusy(false)}
  }
  return <AccountCard title="Verification pending" signOut>
    <p>Open the inbox for <strong className="wrap-anywhere">{user?.email}</strong>. Choose the newest MADEASI verification message, open its link and confirm with the matching login.</p>
    <p>The link lasts 24 hours. {user?.role==='DOCTOR'?'Verify your email to submit credentials and select a hospital.':user?.role==='HOSPITAL_ADMIN'?'Verify your email to track your hospital application and enable review.':'You’ll need to verify before booking or viewing patient information.'}</p>
    <button className={actionStyle} disabled={busy||seconds>0} onClick={resend}>
      {busy?<Loader2 className="animate-spin"/>:seconds?'Resend in '+seconds+'s':'Resend verification'}
    </button>
    {message&&<p role="status">{message}</p>}
    <button className="block min-h-11 font-bold text-teal-700" onClick={async()=>{
      const updated=await refreshUser()
      if(!beta && updated?.role==='DOCTOR' && updated.emailVerified) verifiedDoctorLogin(logout,navigate)
    }}>I verified in another tab</button>
    <button className="block min-h-11 font-semibold" onClick={logout}>Sign out</button>
  </AccountCard>
}

export function VerifyEmail({token}) {
  const {user,loading,login,logout,refreshUser}=useAuth()
  const navigate=useNavigate()
  const [busy,setBusy]=useState(false)
  const [invalid,setInvalid]=useState(!token)
  const [error,setError]=useState('')
  async function submit(e){
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (!user) {
        await login(Object.fromEntries(new FormData(e.currentTarget)))
      } else {
        await apiRequest('/v1/auth/verify-email',{method:'POST',body:{token}})
        if(!beta && user.role==='DOCTOR'){
          verifiedDoctorLogin(logout,navigate)
          return
        }
        const updated=await refreshUser()
        if(updated?.emailVerified) navigate('/email-verified',{replace:true})
        else navigate('/login',{replace:true})
      }
    } catch(err){
      if(user&&err.status===400)setInvalid(true)
      else setError(err.status===429?'Too many attempts. Wait 15 minutes.':user?'Verification failed. Please try again.':'Sign in with the email address that received this message.')
    } finally {setBusy(false)}
  }
  if(invalid)return <AccountCard title="Invalid or expired link" signOut>
    <p>The link may have expired, been used or belong to another account. Check the account and request a new link if needed.</p>
    <Link to="/verification-pending" className={actionStyle}>Check verification status</Link>
  </AccountCard>
  return <AccountCard title="Confirm your email" signOut>
    <p>This confirms access to a mailbox only. It does not establish identity or professional credentials.</p>
    {loading?<p role="status">Checking session…</p>:<form onSubmit={submit}>
      {user?<p className="wrap-anywhere">Confirm the email for <strong>{user.email}</strong>.</p>:<>
        <p>Sign in with the matching account. You’ll confirm in the next step.</p>
        <label className="mt-4 block font-semibold">Email<input className="mt-1 w-full rounded-xl border border-slate-300 p-3" type="email" name="identifier" autoComplete="username" required/></label>
        <label className="mt-4 block font-semibold" htmlFor="verify-password">Password</label>
        <div className="relative mt-1"><PasswordInput id="verify-password" label="password" className="w-full rounded-xl border border-slate-300 p-3" name="password" autoComplete="current-password" required/></div>
      </>}
      {error&&<p role="alert" className="mt-4 text-red-700">{error}</p>}
      <button className={actionStyle} disabled={busy}>{busy?<Loader2 className="animate-spin"/>:user?'Verify email':'Sign in to continue'}</button>
      {user&&<button type="button" className="mt-3 min-h-11 font-semibold text-teal-700" onClick={logout}>Use another account</button>}
    </form>}
  </AccountCard>
}

export function EmailVerified(){
  const {user}=useAuth()
  if(!user?.emailVerified)return <Navigate replace to="/verification-pending"/>
  return <AccountCard title="Email verified" complete signOut>
    <p role="status">Your email is confirmed. You can now use the features available to your account.</p>
    <Link className={actionStyle} to="/dashboard">Open dashboard</Link>
  </AccountCard>
}
