import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { familyDetails, matchingMembers } from '../account/reception'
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

export default function DoctorVisit() {
  const { hospitalId, doctorId } = useParams()
  const { user } = useAuth()
  const target = useLocation().state?.discovery
  const navigate = useNavigate()
  const [booking, setBooking] = useState(Boolean(target?.book))
  const [date, setDate] = useState(target?.date >= todayIST() ? target.date : todayIST())
  const [slot, setSlot] = useState('')
  const [visit, setVisit] = useState(target?.visit)
  const [family,setFamily] = useState(false)
  const [members,setMembers]=useState()
  const [choice,setChoice]=useState('')
  const [matches,setMatches]=useState([])
  async function selectFamily(enabled) {
    setFamily(enabled)
    setChoice('')
    setMatches([])
    setMembers(undefined)
    setError('')
    if(!enabled) return
    try {
      const options=await apiRequest('/v1/appointments/family')
      setMembers(options)
      if(!options.length) setChoice('new')
    } catch(err) { setError(err.message) }
  }
  const [complaint, setComplaint] = useState('')
  const [profile, setProfile] = useState()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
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
    }, 0)
    return () => { active = false; clearTimeout(timer) }
  }, [doctorId])

  function choose(next) {
    setDate(next)
    setSlot('')
    setError('')
  }

  async function confirm(e) {
    e.preventDefault()
    if (busy || !type || !slots.includes(slot)) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData(e.currentTarget)
      const patient = family ? null : await apiRequest('/v1/patients/user/' + user.id)
      const created = family ? await apiRequest('/v1/appointments/family', {
        method:'POST', body:{ ...familyDetails(form,members), hospitalId:Number(hospitalId), doctorId:doctor.id,
          date, slot, type, complaint:complaint.trim() }
      }) : await bookAppointment({
        patientId:patient.id, doctorId:doctor.id, hospitalId:Number(hospitalId),
        appointmentDate:date, slotTime:slot, appointmentType:type,
        isEmergencyPriority:type === 'EMERGENCY_PRIORITY',
        chiefComplaint:complaint.trim() || 'General consultation',
      })
      navigate('/dashboard/patient', {replace:true, state:{ booked:created.id }})
    } catch (err) {
      setError(err.status === 409 ? 'This slot was just taken. Choose another time.' : err.message)
      if (err.status===409) setSlot('')
      refresh()
      setBusy(false)
    }
  }

  return <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
    <Navbar/>
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6">
      {target ? <button className={secondary} onClick={()=>navigate(-1)}>← Back to search results</button> :
        <Link to="/search" className={secondary}>Find Doctors &amp; Hospitals</Link>}
      <h1 className="my-5 text-2xl font-extrabold">{booking ? 'Book Appointment' : 'Doctor Profile'}</h1>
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
            <label className="block font-semibold">Booking for
              <select className={control} value={family?'family':'self'} onChange={e=>selectFamily(e.target.value==='family')}>
                <option value="self">Myself</option><option value="family">Family member</option>
              </select>
            </label>
            {family && <>
              <p className="text-sm">Use your registered number at reception. Booking does not grant access to the patient’s chart.</p>
              {!members && !error && <p role="status">Loading family profiles…</p>}
              {members && <label className="block">Family profile
                <select className={control} name="member" value={choice} required onChange={e=>{setChoice(e.target.value);setMatches([])}}>
                  <option value="">Select existing family member</option>
                  {members.map(m=><option key={m.id} value={m.id}>{m.name} · {m.dob} · {m.relationship || 'Family'} · {m.healthId} · {m.verified?'Checked in before':'Verification pending'}</option>)}
                  <option value="new">Add new family member</option>
                </select>
              </label>}
              {choice==='new' && <div className="space-y-3" onChange={e=>{
                if(['patientName','dob'].includes(e.target.name)){
                  const form=new FormData(e.target.form)
                  setMatches(matchingMembers(members,{name:form.get('patientName'),dob:form.get('dob')}))
                }
              }}>
                <IdentityFields/>
                <label className="block">Relationship to you<input className={control} name="relationship" required maxLength={40}/></label>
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
            <label className="block font-semibold">Chief Complaint
              <textarea rows="3" className={control} value={complaint} onChange={e=>setComplaint(e.target.value)}
                placeholder="Briefly describe your reason for visiting"/>
            </label>
            <button type="submit" disabled={!slots.includes(slot) || !type || (family && (!members || !choice))} className={primary + ' w-full'}>
              {busy ? 'Booking…' : 'Confirm Appointment'}
            </button>
          </fieldset>}
          {error && <p role="alert" className="text-red-800">{error}</p>}
        </form>
      </div>}
    </main>
    <Footer/>
  </div>
}
