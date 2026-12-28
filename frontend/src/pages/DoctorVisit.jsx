import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  clearBookingFamilyTarget,
  clearFollowUpTarget,
  familyDetails,
  matchingMembers,
  peekBookingFamilyTarget,
  peekFollowUpTarget,
  RELATIONSHIPS,
} from '../account/reception'
import { IdentityFields } from '../account/IdentityFields'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { useAuth } from '../context/useAuth'
import { ProfessionalCard } from '../account/DoctorProfile'
import { PatientWeek, TodayStatus } from '../account/PatientAvailability'
import { usePatientCalendar } from '../account/usePatientCalendar'
import { control, panel, primary, secondary, todayIST } from '../account/doctor'
import { consultationLabel } from '../account/discovery'
import { bookAppointment } from '../services/dashboardService'
import { apiRequest } from '../services/apiClient'
import { Fee, Countdown } from '../account/Billing'
import { money, checkout, message, send } from '../account/payment'

export default function DoctorVisit() {
  const { hospitalId, doctorId } = useParams()
  const { user } = useAuth()
  const targetState = useLocation().state
  const target = targetState?.discovery
  const routeFollowUp = targetState?.followUp
  const [followUpCtx] = useState(() => {
    const context=routeFollowUp || peekFollowUpTarget()
    return String(context?.hospitalId)===hospitalId ? context : null
  })
  const navigate = useNavigate()
  const [booking, setBooking] = useState(Boolean(target?.book || followUpCtx))
  const [date, setDate] = useState(() => {
    const preferred = followUpCtx?.recommendedDate || target?.date
    return preferred && preferred >= todayIST() ? preferred : todayIST()
  })
  const [slot, setSlot] = useState('')
  const [visit, setVisit] = useState(followUpCtx ? 'FOLLOW_UP' : target?.visit)
  const [family,setFamily] = useState(Boolean(followUpCtx?.isFamily))
  const [members,setMembers]=useState()
  const [choice,setChoice]=useState('')
  const [matches,setMatches]=useState([])
  const [relDraft,setRelDraft]=useState('Mother')
  const [selfPatient,setSelfPatient]=useState(null)

  async function selectFamily(enabled, preselectId = '') {
    setFamily(enabled)
    setChoice('')
    setMatches([])
    setMembers(undefined)
    setError('')
    if(!enabled) {
      clearBookingFamilyTarget()
      return
    }
    try {
      const options=await apiRequest('/v1/appointments/family')
      setMembers(options)
      if(preselectId && options.some(o=>String(o.id)===String(preselectId))) {
        setChoice(String(preselectId))
      } else if(!options.length) {
        setChoice('new')
      }
    } catch(err) { setError(err.message) }
  }
  const [complaint, setComplaint] = useState(() => followUpCtx?.reason ? `Follow-up: ${followUpCtx.reason}` : '')
  const [profile, setProfile] = useState()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [hold,setHold]=useState()
  const [newName,setNewName]=useState('')
  const [pricing,setPricing]=useState()
  const quoteUrl='/v1/billing/quote?hospital='+hospitalId+'&doctor='+doctorId+
    (followUpCtx?.followUpId?'&follow='+followUpCtx.followUpId:'')
  const quote=pricing?.url===quoteUrl?pricing:undefined
  useEffect(()=>{
    const controller=new AbortController()
    apiRequest(quoteUrl,{signal:controller.signal}).then(result=>setPricing({...result,url:quoteUrl}))
      .catch(e=>{if(!controller.signal.aborted)setPricing({url:quoteUrl,error:e.message})})
    return ()=>controller.abort()
  },[quoteUrl])
  const submitting=useRef(false)
  const { calendar, refresh, error:calendarError } = usePatientCalendar(hospitalId, doctorId, date)
  const doctor = calendar?.doctors.find(d => String(d.id) === doctorId)
  const slots = calendar?.days.find(day => day.date === date)?.available || []
  const types = calendar?.types || []
  const type = types.includes(visit) ? visit : types[0]

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      window.scrollTo(0, 0)
      apiRequest('/v1/doctors/' + doctorId + '/profile')
        .then(value => { if (active) setProfile(value) })
        .catch(err => { if (active) setError(err.message) })
      if (user?.id) {
        apiRequest('/v1/patients/user/' + user.id)
          .then(p => { if (active) setSelfPatient(p) })
          .catch(() => {})
      }
      const targetId = followUpCtx ? (followUpCtx.isFamily ? followUpCtx.patientId : null) : peekBookingFamilyTarget()
      if (targetId) {
        setBooking(true)
        selectFamily(true, targetId)
      }
    }, 0)
    return () => { active = false; clearTimeout(timer) }
  }, [doctorId, user?.id, followUpCtx])

  function choose(next) {
    setDate(next)
    setSlot('')
    setError('')
  }

  async function confirm(e) {
    e.preventDefault()
    if (submitting.current || busy || !doctor || !type || !slots.includes(slot) || !quote || quote.error) return
    submitting.current=true
    setBusy(true)
    setError('')
    try {
      const form = new FormData(e.currentTarget)
      const patient = family ? null : (selfPatient || await apiRequest('/v1/patients/user/' + user.id))
      async function pay() {
        const visit={...(family?familyDetails(form,members):{patientId:patient.id}),hospitalId:Number(hospitalId),
          doctorId:doctor.id,date,slot,type,complaint:complaint.trim() || 'General consultation',followUpId:followUpCtx?.followUpId || null}
        const order=await send('/v1/billing/orders',{visit,family,feePaise:quote.feePaise})
        const result=await checkout(order,setHold)
        if(result.state!=='SUCCESS') throw new Error(message(result)+' Check Payment History in My Appointments.')
        return {id:result.appointment_id,status:result.visit_status}
      }
      const created = quote.feePaise>0 ? await pay() : family ? await apiRequest('/v1/appointments/family', {
        method:'POST', body:{ ...familyDetails(form,members), hospitalId:Number(hospitalId), doctorId:doctor.id,
          date, slot, type, complaint:complaint.trim(), followUpId: followUpCtx?.followUpId || null }
      }) : await bookAppointment({
        patientId:patient.id, doctorId:doctor.id, hospitalId:Number(hospitalId),
        appointmentDate:date, slotTime:slot, appointmentType:type,
        isEmergencyPriority:type === 'EMERGENCY_PRIORITY',
        chiefComplaint:complaint.trim() || 'General consultation',
        followUpId: followUpCtx?.followUpId || null,
      })
      clearBookingFamilyTarget()
      clearFollowUpTarget()
      const selectedMember = family && choice && choice !== 'new'
        ? members?.find(m => String(m.id) === String(choice))
        : null
      const confirmation = {
        id: created.id,
        patientName: family
          ? (choice === 'new' ? String(form.get('patientName') || '').trim() : selectedMember?.name)
          : (patient?.fullName || user?.email),
        bookerName: selfPatient?.fullName || user?.email,
        healthId: family ? selectedMember?.healthId : patient?.madeasiHealthId,
        relationship: family ? (choice === 'new' ? String(form.get('relationship') || '').trim() : selectedMember?.relationship) : null,
        hospital: profile?.hospital || doctor?.hospital || `Hospital #${hospitalId}`,
        doctor: profile?.fullName || doctor?.fullName || `Doctor #${doctorId}`,
        date,
        slot: slot.slice(0, 5),
        status: created.status || 'CONFIRMED',
        isFamily: family,
      }
      navigate('/dashboard/patient', {replace:true, state:{ booked:created.id, confirmation }})
    } catch (err) {
      setError(err.status === 409 ? (err.message || 'This slot was just taken. Choose another time.') :
        (err.message || 'Booking unavailable.')+(quote.feePaise>0 && !err.message?.includes('Payment History')?' Check Payment History before paying again.':''))
      if ([400,409].includes(err.status)) setSlot('')
      submitting.current=false
      refresh()
      setBusy(false)
      setHold(null)
    }
  }

  return <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
    <Navbar/>
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6">
      {target ? <button className={secondary} onClick={()=>navigate(-1)}>← Back to search results</button> :
        <Link to="/search" className={secondary}>Find Doctors &amp; Hospitals</Link>}
      <h1 className="my-5 text-2xl font-extrabold">{followUpCtx ? 'Book Follow-up Appointment' : booking ? 'Book Appointment' : 'Doctor Profile'}</h1>
      {followUpCtx && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
        <div>
          <strong className="text-sm text-[#123B70]">Follow-up Visit · Recommendation #{followUpCtx.followUpId}</strong>
          <p className="mt-0.5">Patient: <strong>{followUpCtx.patientName}</strong> · Target Date: <strong>{followUpCtx.recommendedDate}</strong> · Reason: {followUpCtx.reason}</p>
          {followUpCtx.previous && <p>Previous consultation #{followUpCtx.previous} {followUpCtx.reports && ' · '+followUpCtx.reports}</p>}
        </div>
        <button type="button" className={secondary} onClick={()=>{
          clearFollowUpTarget()
          clearBookingFamilyTarget()
          navigate('/dashboard/patient#my-health-records')
        }}>Exit follow-up booking</button>
        <Link to={`/search/hospitals/${hospitalId}#doctors`} className={secondary + ' text-xs'}>
          Choose another doctor at this hospital →
        </Link>
      </div>}
      {calendarError && <p role="alert" className="mb-4 text-red-800">{calendarError} <button className={secondary} onClick={refresh}>Retry</button></p>}
      {calendar && !doctor && <p role="alert">This doctor is no longer listed at this hospital.</p>}
      {!profile && error && <p role="alert">{error}</p>}
      {!profile && !error && <p role="status">Loading doctor profile…</p>}
      {profile && <div className="grid items-start gap-5 lg:grid-cols-[2fr_3fr]">
        <section className={panel + ' space-y-4'}>
          <ProfessionalCard profile={{...profile,types}}>
            {doctor && <TodayStatus status={doctor.todayStatus} emergency={doctor.emergency}/>}
          </ProfessionalCard>
          {profile.demo && <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">Demo doctor · Appointments here are for practice only.</p>}
          {!booking && slots.length > 0 && <p className="text-sm">Available times · {slots.map(t=>t.slice(0,5)).join(', ')} IST</p>}
          {!booking && <button className={primary + ' w-full'} disabled={!doctor || !calendar.next}
            onClick={() => {
              setBooking(true)
              if (!slots.length) choose(calendar.next.slice(0,10))
              document.getElementById('visit-date')?.focus()
            }}>Book Appointment</button>}
        </section>
        <form className={panel + ' min-w-0 space-y-5'} onSubmit={confirm}>
          <label className="block font-semibold">Appointment date
            <input id="visit-date" className={control} type="date" min={todayIST()} value={date}
              onChange={e=>choose(e.target.value)} required/>
          </label>
          {!calendar && !calendarError && <p role="status">Checking availability…</p>}
          {doctor && <PatientWeek calendar={calendar} date={date} choose={choose}/>}
          {booking && doctor && <fieldset disabled={busy} className="min-w-0 space-y-4">
            <legend className="font-bold">Available times · IST</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {slots.map(time => <button type="button" key={time} aria-pressed={slot===time}
                className={slot===time ? primary : secondary} onClick={()=>{setSlot(time);setError('')}}>{time.slice(0,5)}</button>)}
              {!slots.length && <p className="text-slate-600">No available slots on this date. Choose another day.</p>}
            </div>
            {slot && !slots.includes(slot) && <p role="alert">This time is no longer available. Choose another slot.</p>}
            <label className="block font-semibold">Visit Type
              <select className={control} value={type || ''} onChange={e=>setVisit(e.target.value)} required>
                {types.map(v=><option key={v} value={v}>{consultationLabel(v)}</option>)}
              </select>
            </label>
            <div className="space-y-2 rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Who is this appointment for?</p>
              <label className="block font-semibold">Booking for
                <select className={control} disabled={!!followUpCtx} value={family?'family':'self'} onChange={e=>selectFamily(e.target.value==='family')}>
                  <option value="self">Myself</option><option value="family">Family member</option>
                </select>
              </label>
            </div>
            {family && <>
              <p className="text-sm text-slate-600">The family member can visit reception independently with the Appointment ID and registered contact number. Booking does not automatically share confidential medical charts.</p>
              {!members && !error && <p role="status">Loading family profiles…</p>}
              {members && <label className="block">Family profile
                <select className={control} name="member" value={choice} required onChange={e=>{setChoice(e.target.value);setMatches([])}}>
                  <option value="">Select existing family member</option>
                  {members.filter(m=>!followUpCtx || m.id===followUpCtx.patientId).map(m=><option key={m.id} value={m.id}>{m.name} · {m.dob} · {m.relationship || 'Family'} · {m.healthId} · {m.verified?'Verified':'Verification pending'}</option>)}
                  {!followUpCtx && <option value="new">Add new family member</option>}
                </select>
              </label>}
              {choice==='new' && <div className="space-y-3" onChange={e=>{
                if(['patientName','dob'].includes(e.target.name)){
                  const form=new FormData(e.target.form)
                  setNewName(form.get('patientName'))
                  setMatches(matchingMembers(members,{name:form.get('patientName'),dob:form.get('dob')}))
                }
              }}>
                <IdentityFields/>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {RELATIONSHIPS.map(rel=><button key={rel} type="button" onClick={()=>setRelDraft(rel)}
                      className={'rounded-lg px-2.5 py-1 text-xs font-semibold '+(relDraft===rel?'bg-[#123B70] text-white':'bg-slate-100 text-slate-700 hover:bg-slate-200')}>{rel}</button>)}
                  </div>
                  <label className="block">Relationship to you
                    <input className={control} name="relationship" value={relDraft} onChange={e=>setRelDraft(e.target.value)}
                      list="family-rel-options" required maxLength={40}/>
                  </label>
                  <datalist id="family-rel-options">
                    {RELATIONSHIPS.map(rel=><option key={rel} value={rel}/>)}
                  </datalist>
                </div>
                <label className="block">Patient contact (optional)<input type="tel" name="contact" className={control} maxLength={20}/></label>
                {matches.length>0 && <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm">
                  <strong>Possible matches · Confirm the Health ID</strong>
                  {matches.map(m=><button type="button" className={secondary+' block wrap-anywhere'} key={m.id}
                    onClick={()=>setChoice(String(m.id))}>Use {m.name} · {m.healthId}</button>)}
                  <label className="block"><input type="checkbox" name="distinct" required/> I verified this is a different person</label>
                </div>}
              </div>}
              {choice && choice!=='new' && <label className="block"><input key={choice} type="checkbox" required/> I confirmed the patient’s details and Health ID</label>}
            </>}
            {slot && <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-xs space-y-1">
              <strong className="text-[#123B70]">Booking Summary</strong>
              <p>Patient: <strong>{family ? (choice==='new' ? newName || 'New family member' : (members?.find(m=>String(m.id)===choice)?.name || 'Select family member')) : (selfPatient?.fullName || 'Myself')}</strong></p>
              <p>Doctor &amp; Hospital: {profile?.fullName} · {profile?.hospital}</p>
              <p>Appointment: {date} at {slot.slice(0,5)} IST</p>
              <Fee quote={quote}/>
            </div>}
            <label className="block font-semibold">Chief Complaint
              <textarea rows="3" className={control} value={complaint} onChange={e=>setComplaint(e.target.value)}
                placeholder="Briefly describe your reason for visiting"/>
            </label>
            <button type="submit" disabled={!quote || quote.error || (quote.feePaise>0 && !quote.enabled) || !slots.includes(slot) || !type || (family && (!members || !choice))} className={primary + ' w-full'}>
              {busy ? 'Booking…' : quote?.feePaise>0?'Pay '+money(quote.feePaise)+' & Confirm Appointment':'Confirm Appointment'}
            </button>
          </fieldset>}
          {hold && <Countdown hold={hold}/>}
          {error && <p role="alert" className="text-red-800">{error} <Link className="underline" to="/dashboard/patient#my-appointments">My Appointments</Link></p>}
        </form>
      </div>}
    </main>
    <Footer/>
  </div>
}
