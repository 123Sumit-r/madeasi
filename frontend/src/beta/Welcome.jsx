import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { accounts } from '../account/policy'
import { ArrowRight, CalendarDays, FlaskConical, MessageSquareText, ShieldCheck, TicketCheck } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { createPatientProfile } from '../services/authService'
import { demoIdentity } from './config'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

export function FeedbackLink({ light = false }) {
  return <Link to="/feedback" className={'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-4 ' + (light ? 'bg-white text-teal-800 hover:bg-teal-50' : 'bg-teal-700 text-white hover:bg-teal-800')}>
    <MessageSquareText size={17} aria-hidden />Give Feedback
  </Link>
}
export function Banner() {
  return <aside className="bg-[#092d50] px-4 py-2.5 text-center text-xs leading-5 text-blue-50">
    <strong className="text-teal-200">MADEASI Public Beta · Academic demonstration only. </strong>
    All providers and records are fictional. Never enter real personal or medical information.
  </aside>
}
export function Welcome() {
  const { isAuthenticated } = useAuth()
  const steps = [
    [ShieldCheck, 'Create a test identity', accounts?'Save the generated login. Confirm the message in your test inbox before booking.':'Use the generated alias and password. No real email, phone or health ID is needed.'],
    [CalendarDays, 'Find an appointment', 'Search for Juniper Demo Hospital. Choose a doctor, future date and available time.'],
    [TicketCheck, 'Follow your token', 'Check the simulated queue, change your slot or cancel. Try a fictional AI example.'],
    [MessageSquareText, 'Tell us what worked', 'Rate five parts of the experience. Describe a bug or suggest a change without sharing private details.'],
  ]
  return <div className="min-h-screen bg-slate-50 text-[#103459]"><Navbar />
    <main className="mx-auto max-w-6xl px-5 py-8 sm:py-14">
      <section className="grid items-center gap-8 rounded-3xl bg-[#123b70] p-6 text-white sm:p-12 lg:grid-cols-[1.5fr_1fr]">
        <div><span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-teal-200"><FlaskConical size={16}/> {accounts?'V1.1 development':'V1.0.0-beta.1'}</span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl">Try a hospital visit<br/>from home.</h1>
          <p className="mt-4 max-w-lg leading-7 text-blue-100">Explore how MADEASI handles outpatient appointments and queues. Nothing you book here reserves real care.</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link className="inline-flex items-center gap-2 rounded-xl bg-teal-300 px-4 py-3 text-sm font-bold text-blue-950" to={isAuthenticated?'/dashboard':'/register'}>{isAuthenticated?'Open dashboard':'Create demo patient'}<ArrowRight size={16}/></Link><FeedbackLink light /></div>
        </div>
        <div className="rounded-2xl bg-white p-6 text-[#123b70] shadow-xl">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide">Sample queue<span className="rounded-full bg-teal-50 px-3 py-1 text-teal-800">Simulation</span></div>
          <p className="mt-6 text-lg font-bold">Juniper Demo Hospital</p><p className="text-sm text-slate-600">General Medicine · Outpatient</p>
          <div className="mt-5 flex items-end justify-between border-t border-dashed border-slate-300 pt-5"><div><p className="text-xs text-slate-500">Your token</p><strong className="text-5xl">04</strong></div><div className="text-right text-sm text-slate-600">Now serving<p className="text-xl font-bold text-teal-700">02</p></div></div>
        </div>
      </section>
      <h2 className="mb-5 mt-10 text-2xl font-bold">Your testing guide</h2>
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{steps.map(([Icon,title,body],i)=><li key={title} className="rounded-2xl border border-slate-200 bg-white p-5"><Icon className="mb-4 text-teal-700"/><strong>{i+1}. {title}</strong><p className="mt-2 text-sm leading-6 text-slate-600">{body}</p></li>)}</ol>
    </main><Footer /></div>
}
export function DemoRegister() {
  const navigate=useNavigate()
  const { register, isAuthenticated } = useAuth()
  const [identity] = useState(() => demoIdentity(accounts && window.location.origin === 'http://127.0.0.1:18113'
    ? window.location.hash : ''))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function create(){
    setBusy(true)
    try {
      const auth=await register(identity)
      if(accounts){navigate('/verification-pending',{replace:true});return}
      const {fullName,madeasiHealthId,dateOfBirth,gender}=identity
      await createPatientProfile({userId:auth.user.id,fullName,madeasiHealthId,dateOfBirth,gender},auth.accessToken)
    } catch { setError('Setup could not finish. Contact your beta coordinator before trying again.') }
    finally { setBusy(false) }
  }
  return <div className="min-h-screen bg-slate-50 text-[#123b70]"><Navbar/>
    <main className="mx-auto max-w-xl px-4 py-12"><section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-9">
      <ShieldCheck className="text-teal-700" size={32}/><h1 className="mt-4 text-2xl font-bold">Your demo patient</h1>
      {(!isAuthenticated || busy || error) && <><p className="mt-3 text-sm leading-6 text-slate-600">Save this generated login privately before continuing. Use it only for this beta. {accounts?'Check your test inbox for a verification link.':'No messages will be sent.'}</p>
        <div className="my-5 grid gap-4 rounded-xl bg-slate-50 p-4 text-sm">
          <p>Demo email <code data-testid="demo-email" className="mt-1 block break-all font-semibold">{identity.email}</code></p>
          <details><summary className="cursor-pointer font-semibold">Show demo password</summary><code data-testid="demo-password" className="mt-2 block break-all">{identity.password}</code></details>
        </div></>}
      {error ? <p role="alert">{error}</p> : isAuthenticated && !busy ? <Link className="mt-6 inline-block font-bold text-teal-700 underline" to="/dashboard">Open dashboard</Link> :
        <button className="w-full rounded-xl bg-teal-700 p-3 font-bold text-white" onClick={create} disabled={busy}>{busy?'Creating…':'Register demo patient'}</button>}
    </section></main><Footer/></div>
}
