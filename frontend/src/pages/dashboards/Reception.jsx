import { useCallback, useEffect, useRef, useState } from 'react'
import { Billing,Countdown } from '../../account/Billing'
import { checkout, money, terms, message } from '../../account/payment'
import { PdfActions } from '../../account/Prescriptions'
import Navbar from '../../components/Navbar'
import { apiRequest } from '../../services/apiClient'
import { dashboard, onRefresh } from '../../services/live'
import { control, panel, primary, secondary } from '../../account/doctor'
import { queueLabel, clinicTime } from '../../account/queue'
import { identity, pendingArrival, canCallNext } from '../../account/reception'
import { IdentityFields } from '../../account/IdentityFields'
import { consultationLabel } from '../../account/discovery'

const path='/v1/reception'
const time=value=>value ? new Date(value).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}) : ''
const post=(route,body)=>apiRequest(path+route,{method:'POST',body})

function WalkIn({ doctors, run, submit, commit }) {
  const [method,setMethod]=useState('')
  const [existing,setExisting]=useState(true)
  const [match,setMatch]=useState()
  const [matches,setMatches]=useState([])
  const [doctor,setDoctor]=useState('')
  const [slots,setSlots]=useState()
  const [error,setError]=useState('')
  useEffect(()=>{
    if(!doctor) return
    let active=true
    apiRequest(path+'/doctors/'+doctor+'/slots').then(data=>{if(active)setSlots(data)})
      .catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[doctor])

  function register(e) {
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const booking={doctorId:Number(doctor),slot:data.get('slot'),type:data.get('type'),verified:true,
      method:slots.feePaise?method:null,feePaise:slots.feePaise,externalRef:data.get('externalRef')}
    if(existing) return submit('/walk-in',{...booking,healthId:match.healthId,patientId:match.id,phone:match.phone})
    const patient=identity(data)
    const phone=data.get('phone')
    run(async()=>{
      const candidates=await post('/matches',{name:patient.name,dob:patient.dob,phone})
      if(candidates.length && (!data.has('distinct') || candidates.some(c=>!matches.some(m=>m.id===c.id)))) {
        setMatches(candidates.map(c=>({...c,phone})))
        return
      }
      await commit('/walk-in',{...booking,patient,phone,distinctFrom:candidates.map(c=>c.id)})
    })
  }

  return <div className="space-y-4">
    <label className="block">Patient record<select className={control} value={existing?'existing':'new'}
      onChange={e=>{setExisting(e.target.value==='existing');setMatch(null);setMatches([])}}>
      <option value="existing">Find a verified record</option><option value="new">New patient without a record</option>
    </select></label>
    {existing && !match && <form className="grid gap-3" onChange={()=>setMatch(null)} onSubmit={e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(e.currentTarget))
      run(async()=>setMatch({...await post('/identify',data),phone:data.phone}))
    }}>
      <label>Health ID<input className={control} name="healthId" required/></label>
      <label>Registered contact<input className={control} name="phone" type="tel" required/></label>
      <button className={secondary}>Find patient</button>
    </form>}
    {(!existing || match) && <form className="grid gap-3" onSubmit={register}>
      {existing ? <>
        <strong className="wrap-anywhere">{match.name} · Born {match.dob} · {match.healthId}</strong>
        <button type="button" className={secondary} onClick={()=>setMatch(null)}>Change patient</button>
      </> : <div className="grid gap-3" onChange={e=>{if(e.target.name!=='distinct') setMatches([])}}>
        <p>We’ll check for matching hospital records before registration.</p>
        <IdentityFields/><label>Contact number<input className={control} name="phone" type="tel" required/></label>
        {matches.length>0 && <div className="grid gap-2 rounded-xl bg-amber-50 p-3">
          <strong>Possible matches · Verify identity and Health ID</strong>
          {matches.map(m=><button className={secondary+' wrap-anywhere'} type="button" key={m.id}
            onClick={()=>{setMatch(m);setExisting(true);setMatches([])}}>
            Use {m.name} · {m.dob} · {m.healthId}</button>)}
          <label><input type="checkbox" required name="distinct"/> I confirmed this patient is a different person</label>
        </div>}
      </div>}
      <label>Doctor<select className={control} required value={doctor}
        onChange={e=>{setDoctor(e.target.value);setSlots(null);setError('')}}>
        <option value="">Choose a doctor</option>
        {doctors.map(d=><option key={d.id} value={d.id} disabled={d.paused}>{d.name} · {d.department}{d.paused?' · Paused':''}</option>)}
      </select></label>
      {error && <p role="alert">{error}</p>}
      {doctor && !slots && !error && <p role="status">Checking availability…</p>}
      {slots && (slots.times.length ? <>
        <label>Available time · IST<select className={control} name="slot" required>
          {slots.times.map(t=><option key={t} value={t}>{t.slice(0,5)}</option>)}
        </select></label>
        <label>Visit type<select className={control} name="type" required>
          {slots.types.map(t=><option key={t} value={t}>{consultationLabel(t)}</option>)}
        </select></label>
        {slots.feePaise>0 ? <>
          <label>Consultation fee · {money(slots.feePaise)}
            <select required className={control} value={method} onChange={e=>setMethod(e.target.value)}>
              <option value="">Choose payment</option><option value="CASH">Cash collected</option>
              <option value="EXTERNAL">External payment · manual</option>
              {slots.online && <option value="RAZORPAY">Razorpay · Test Mode</option>}
            </select>
          </label>
          {method==='EXTERNAL' && <label>External receipt reference<input name="externalRef" required className={control} maxLength={80}/></label>}
          <p className="text-sm">{terms}</p>
          {method && method!=='RAZORPAY' && <label key={method}><input required type="checkbox"/> I received {money(slots.feePaise)}</label>}
        </>:<p>No payment required.</p>}
        <label key={match?.id || matches.length}><input required type="checkbox"/> I verified the patient’s identity and visit details</label>
        <button className={primary}>{slots.feePaise && method==='RAZORPAY'?'Open Test Checkout':'Register and issue token'}</button>
      </> : <p>No available slots today.</p>)}
    </form>}
  </div>
}

function Online({ run, submit, date }) {
  const [match,setMatch]=useState()
  const [candidates,setCandidates]=useState([])
  const [idVal,setIdVal]=useState('')
  const [phoneVal,setPhoneVal]=useState('')
  const [queryVal,setQueryVal]=useState('')

  return <div className="space-y-4">
    <form className="grid gap-2" onSubmit={e=>{
      e.preventDefault()
      setMatch(null)
      run(async()=>{
        const list=await post('/online-search',{query:queryVal})
        setCandidates(list)
      })
    }}>
      <label>Quick search online arrivals
        <input className={control} value={queryVal} onChange={e=>setQueryVal(e.target.value)}
          placeholder="Appointment ID, Health ID, name, phone or time (HH:mm)" required/>
      </label>
      <button className={secondary}>Lookup pending bookings</button>
    </form>

    {candidates.length > 0 && <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
      <strong className="text-[#123B70]">Matching online appointments ({candidates.length})</strong>
      {candidates.map(c => <button key={c.id} type="button" className={secondary + ' block w-full text-left wrap-anywhere'}
        onClick={()=>{
          setIdVal(String(c.id))
          if(c.lookup_phone) setPhoneVal(c.lookup_phone)
          setMatch({...c, booking:{id:c.id, phone:c.lookup_phone || phoneVal}})
        }}>
        #{c.id} · <strong>{c.full_name}</strong>{c.relationship ? ` (${c.relationship})` : ''} · {c.doctor} · {c.slot_time?.slice(0,5)}
        {c.visit_type === 'FOLLOW_UP' || c.follow_up_id ? <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">Follow-up Visit</span> : null}
        {c.family && <span className="block text-[11px] text-slate-600">Booked by: {c.booker_name}</span>}
      </button>)}
    </div>}

    <form className="grid gap-3 border-t border-slate-100 pt-3" onChange={()=>setMatch(null)} onSubmit={e=>{
      e.preventDefault()
      const booking={id:Number(idVal), phone:phoneVal}
      run(async()=>setMatch({...await post('/verify',booking),booking}))
    }}>
      <label>Appointment ID<input className={control} name="id" type="number" min="1" value={idVal} onChange={e=>setIdVal(e.target.value)} required/></label>
      <label>Booking account’s or patient’s mobile number<input className={control} type="tel" name="phone" value={phoneVal} onChange={e=>setPhoneVal(e.target.value)} required/></label>
      <button className={secondary}>Find appointment</button>
    </form>
    {match && <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
      {match.family && <p className="font-semibold text-teal-800">
        Family booking{match.relationship ? ` (${match.relationship})` : ''} · Booked by {match.booker_name || 'family account'} · Verify the person receiving care
      </p>}
      {(match.visit_type === 'FOLLOW_UP' || match.follow_up_id) && <p className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
        Follow-up Visit
      </p>}
      <strong>{match.full_name} · Born {match.date_of_birth}</strong>
      {match.health_id && <p className="text-xs text-slate-600">
        Health ID: <strong>{match.health_id}</strong> · {match.identity_verified ? 'Verified Patient' : 'Unverified dependent (verify identity at desk)'}
      </p>}
      <p>{match.doctor} · {match.appointment_date} · {match.slot_time?.slice(0,5)} IST · {match.status}</p>
      {date===match.appointment_date && pendingArrival(match) &&
        <form className="grid gap-3" onSubmit={e=>{
          e.preventDefault()
          submit('/check-in',{booking:match.booking,patientId:match.patient_id,verified:true,
            review:new FormData(e.currentTarget).get('review')})
        }}>
          <label>Late arrival review<input className={control} name="review" maxLength={500} placeholder="Confirm availability if late"/></label>
          <label><input type="checkbox" required/> I verified the actual patient and booking</label>
          <button className={primary}>Confirm arrival and activate token</button>
        </form>}
    </div>}
  </div>
}

function PatientDecision({visit:v, submit,busy}) {
  const [healthId,setHealthId]=useState('')
  const [verified,setVerified]=useState(false)
  const [opened,setOpened]=useState(false)
  const consent=v.status==='IN_CONSULTATION'
  if(v.handed) return <span className="font-bold text-teal-800">Prescription handed over</span>
  const route='/'+v.id+'/prescription/'+v.rx_version
  const check={verified,healthId:healthId.trim()}
  const disabled=busy || !verified || !check.healthId
  return <details className="w-full rounded-xl bg-white p-3">
    <summary className="cursor-pointer font-bold text-teal-900">{consent ?
      (v.shared?'Withdraw history permission':'Record history permission') :
      'Prescription handoff · Issued v'+v.rx_version}</summary>
    <div className="mt-3 grid gap-3">
      <p>{v.patient} · Appointment #{v.id} · {v.queue_token}</p>
      <label>Patient’s Health ID<input className={control} autoComplete="off" value={healthId}
        onChange={e=>{setHealthId(e.target.value);setVerified(false);setOpened(false)}}/></label>
      <label><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> I verified the patient in person{consent &&
        (v.shared?' and they withdrew permission.':' and they agreed to share this hospital’s previous summaries, prescriptions and lab records with the assigned doctor for this visit.')}</label>
      {consent ? <button className={secondary} disabled={disabled}
        onClick={()=>submit('/'+v.id+'/consent?grant='+!v.shared,check)}>{v.shared?'Withdraw permission':'Record permission'}</button> : <>
        <PdfActions rx={{version:v.rx_version}} disabled={disabled} onReady={()=>setOpened(true)}
          fetchPdf={print=>apiRequest(path+route+'/pdf?output='+(print?'PRINT':'DOWNLOAD'),{method:'POST',body:check,download:true})}/>
        {opened && <button className={primary} disabled={disabled}
          onClick={()=>submit(route+'/handoff',check)}>Confirm prescription handed to patient</button>}
      </>}
    </div>
  </details>
}

export default function Reception() {
  const [data,setData]=useState()
  const [walk,setWalk]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [receipt,setReceipt]=useState()
  const [arrivalForm,setArrivalForm]=useState(0)
  const sequence=useRef(0)
  const pendingAction=useRef(false)
  const load=useCallback(async()=>{
    const key=++sequence.current
    try {
      const result=await apiRequest(path)
      if(key===sequence.current) {
        setData(result)
        setReceipt(previous=>previous && result.visits.some(v=>v.id===previous.id && v.status===previous.status) ? previous : null)
      }
    } catch(e) { setError(e.message) }
  },[])
  useEffect(()=>{
    const initial=setTimeout(load,0)
    const stop=onRefresh(dashboard,load)
    return ()=>{clearTimeout(initial);stop()}
  },[load])

  async function run(action) {
    if(pendingAction.current) return
    pendingAction.current=true
    setBusy(true)
    setError('')
    try { await action() } catch(e) { setError(e.message) }
    finally { pendingAction.current=false;setBusy(false) }
  }
  const [hold,setHold]=useState()
  const [billingUpdate,setBillingUpdate]=useState(0)
  async function commit(route,body) {
    if(route==='/walk-in' && body.method==='RAZORPAY') {
      try {
        const result=await checkout(await post('/billing/orders',body),setHold)
        setError(message(result)+' Open Walk-in billing & receipts.')
      } finally {setHold(null);setBillingUpdate(n=>n+1)}
      return
    }
    const saved=await post(route,body)
    if(route==='/walk-in')setBillingUpdate(n=>n+1)
    setReceipt(saved?.id ? saved : null)
    if(saved?.status==='WAITING') setArrivalForm(key=>key+1)
    await load()
  }
  function submit(route,body) {
    return run(()=>commit(route,body))
  }

  const policy=data?.policy
  const ready=data?.visits.filter(v=>v.status==='CONSULTATION_COMPLETED')
  return <div className="min-h-screen bg-[#F7FAFC] text-slate-800"><Navbar/>
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-8">
      <header className="rounded-3xl bg-gradient-to-r from-[#123B70] to-teal-600 p-6 text-white">
        <h1 className="text-2xl font-extrabold">Reception · {data?.hospital}</h1>
        {policy && <p className="mt-2 text-sm">{data.date} · IST · Late arrival {policy.lateArrivalGraceMins==null?'requires review':policy.lateArrivalGraceMins+' min grace'+(policy.allowLateCheckIn?'':' then reschedule')}
          {' · '}No-show {policy.noShowCutoffMins==null?'requires manual review':'review after '+policy.noShowCutoffMins+' min'}</p>}
      </header>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      {receipt && <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-teal-50 p-4 font-bold text-teal-900">
        #{receipt.id} · {receipt.status.replaceAll('_',' ')} {receipt.token}
        {receipt.status==='WAITING' && ' · Health ID '+receipt.healthId}
        <button className={secondary} onClick={()=>setReceipt(null)}>Dismiss</button>
      </div>}
      <div role="status" aria-live="polite">{ready?.length>0 && <p className="rounded-xl bg-amber-50 p-4 font-bold">
        Consultation complete · Confirm departure for {ready.map(v=>v.doctor+' '+v.queue_token).join(', ')}</p>}</div>
      {hold && <Countdown hold={hold}/>}
      {data && <Billing desk refresh={billingUpdate} onChange={()=>{setArrivalForm(key=>key+1);load()}}/>}
      {!data && !error && <p role="status">Loading today’s appointments…</p>}
      {data && <div className="grid items-start gap-5 lg:grid-cols-[22rem_1fr]">
        <fieldset disabled={busy} className={panel+' min-w-0 space-y-4'} key={arrivalForm} onChangeCapture={()=>setReceipt(null)}>
          <h2 className="text-lg font-bold">Patient arrival</h2>
          <div className="grid grid-cols-2 gap-2">{['Online','Walk-in'].map((name,i)=>
            <button key={name} className={walk===!!i?primary:secondary} aria-pressed={walk===!!i}
              onClick={()=>{setWalk(!!i);setReceipt(null);setError('')}}>{name}</button>)}</div>
          {walk ? <WalkIn commit={commit} doctors={data.doctors} run={run} submit={submit}/> : <Online date={data.date} run={run} submit={submit}/>}
        </fieldset>
        <section className={panel+' min-w-0 space-y-4'}>
          <h2 className="text-lg font-bold">Today’s queue</h2>
          {!data.visits.length && <p>No appointments today.</p>}
          {[...new Set(data.visits.map(v=>v.doctor_id))].map(id=>{
            const rank=v=>['CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED'].includes(v.status)?0:
              v.status==='WAITING'&&v.checked_in_at?1:pendingArrival(v)?2:3
            const rows=data.visits.filter(v=>v.doctor_id===id).sort((a,b)=>rank(a)-rank(b) || (a.queue_order??0)-(b.queue_order??0))
            const available=data.doctors.find(d=>d.id===id)
            const waiting=rows.filter(v=>v.status==='WAITING' && v.checked_in_at)
            const count=fn=>rows.filter(v=>v.queue && fn(v.queue)).length
            return <article key={id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-[#123B70]">{rows[0].doctor} · {waiting.length} waiting</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button className={secondary} disabled={busy}
                    onClick={()=>submit('/doctors/'+id+'/queue-paused?paused='+!available?.paused)}>
                    {available?.paused?'Resume queue':'Pause queue'}
                  </button>
                  <button className={primary} disabled={busy || !canCallNext(available,rows)}
                    onClick={()=>submit('/doctors/'+id+'/next')}>{available?.paused?'Queue paused':'Call next'}</button>
                </div>
              </div>
              <p className="text-sm text-slate-600">{count(q=>q.state==='VIRTUAL_WAITING')} virtual · {count(q=>q.expectedSoon)} due soon · {count(q=>q.eligible)} eligible · {count(q=>q.state==='SKIPPED')} skipped</p>
              <p className="text-sm text-slate-600">{rows.filter(v=>v.checked_in_at && rank(v)<2).length} checked in · {rows.filter(v=>v.is_late_arrival).length} late · {count(q=>q.state==='NO_SHOW')} no-show · {count(q=>q.state==='COMPLETED')} completed</p>
              {rows.map(v=>{
                const pending=pendingArrival(v)
                return <div key={v.id} data-visit={v.id} className={'flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 wrap-anywhere '+(rank(v)===0?'bg-teal-50 ring-1 ring-teal-200':'bg-slate-50')}>
                  <div><strong>{v.queue_token} {v.patient}</strong> · #{v.id} · {v.slot_time?.slice(0,5)}
                    {v.queue && <p className="font-semibold text-teal-800">
                      {queueLabel(v.queue.state)}{v.queue.eligible?' · Eligible':''}{v.queue.expectedSoon?' · Expected soon':''}
                      {v.queue.availability!=='Open' && ' · '+v.queue.availability}
                      {v.queue.estimated && ' · Est. '+clinicTime(v.queue.estimated)+' IST'}
                      {v.queue.delayed && ' · Delayed'}</p>}
                    {v.lab_visit && <p className="text-xs text-teal-800">{v.lab_visit}</p>}
                    {v.follow_status && <p className="text-xs">Follow-up · {v.follow_status.replaceAll('_',' ')}</p>}
                    {(v.visit_type === 'FOLLOW_UP' || v.follow_up_id) && <span className="ml-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">Follow-up Visit</span>}
                    <p>{pending?'Awaiting arrival':v.status.replaceAll('_',' ')} · {v.booking_source.replace('_',' ')}{v.is_late_arrival?' · Late':''}</p>
                    {v.checked_in_at && <small>Arrived {time(v.checked_in_at)} {v.visit_completed_at && ' · Left '+time(v.visit_completed_at)}</small>}
                  </div>
                  {v.accountless && (v.status==='IN_CONSULTATION'||v.rx_version!=null) &&
                    <PatientDecision key={[v.id,v.status,v.rx_version,v.shared].join('-')} visit={v} submit={submit} busy={busy}/>}
                  {v.status==='CONSULTATION_COMPLETED' && <button className={primary} disabled={busy}
                    onClick={()=>{
                      if(!v.rx_version || v.handed || window.confirm('Departure closes prescription access. Leave without a recorded handoff?'))
                        submit('/'+v.id+'/depart')
                    }}>Confirm departure</button>}
                  {pending && v.queue && (policy.queue?.allowSkip!==false || v.queue.state==='SKIPPED') && <details>
                    <summary className="cursor-pointer font-semibold text-[#123B70]">{v.queue.state==='SKIPPED'?'Restore booking':'Temporary skip'}</summary>
                    <form className="mt-2 grid gap-2" onSubmit={e=>{
                      e.preventDefault()
                      submit('/'+v.id+'/skip?skipped='+(v.queue.state!=='SKIPPED'),{reason:new FormData(e.currentTarget).get('reason')})
                    }}>
                      <label>Review reason<input name="reason" className={control} required maxLength={500}/></label>
                      <small>{policy.queue?.checkInGrace==null?'Manual review':policy.queue.checkInGrace+' min grace'} · Arrival verification still required</small>
                      <button className={secondary} disabled={busy}>{v.queue.state==='SKIPPED'?'Restore for check-in':'Confirm skip'}</button>
                    </form>
                  </details>}
                  {(pending || v.status==='CALLED') && <details>
                    <summary className="cursor-pointer font-semibold text-slate-700">No-show review</summary>
                    <form className="mt-2 grid gap-2" onSubmit={e=>{
                      e.preventDefault()
                      submit('/'+v.id+'/no-show',{reason:new FormData(e.currentTarget).get('reason')})
                    }}>
                      <label>Review reason<input name="reason" className={control} required maxLength={500}/></label>
                      <button disabled={busy} className={secondary}>Confirm no-show</button>
                    </form>
                  </details>}
                </div>
              })}
            </article>
          })}
        </section>
      </div>}
    </main>
  </div>
}
