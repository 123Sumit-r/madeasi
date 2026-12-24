import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { Stethoscope, FileCheck2, Building2, Download } from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { useAuth } from '../context/useAuth'
import { apiRequest } from '../services/apiClient'
import { dashboard, onRefresh } from '../services/live'
import PasswordInput from './PasswordInput'
import { accounts, guidance, passwordIssue } from './policy'
import { beta } from '../beta/config'
import { visitNames, primary, secondary, control, panel } from './doctor'
import { decisions, labels, documents, siteFrom, doctorDestination, resumeStep, eligibleChoices } from './doctorApplication'

const currentYear=new Date().getFullYear()
const path='/v1/doctor-applications'
const title='text-xl tracking-tight font-extrabold text-[#123B70]'
const grid='grid gap-4 sm:grid-cols-2'
const stack='space-y-4 text-sm text-slate-700 wrap-anywhere'
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
const date=value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})
const message=e=>e.status===429?'Too many attempts. Try again in 15 minutes.':
  e.status===409 && e.message.includes('constraints')?'This account, registration, invitation or hospital association already exists.':
    e.validationErrors?Object.entries(e.validationErrors).map(([key,value])=>key+' '+value).join(' · '):e.message

function useTask(){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('')
  async function run(task,notice=''){
    if(busy)return
    setBusy(true); setError(''); setSuccess('')
    try{await task();setSuccess(notice)}catch(e){setError(message(e))}finally{setBusy(false)}
  }
  const feedback=error?<p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>:
    busy||success?<p role="status" className="rounded-xl bg-teal-50 p-3 text-teal-900">{busy?'Please wait…':success}</p>:null
  return {busy,run,feedback}
}
function AdminNotices(){
  const {user}=useAuth()
  const [rows,setRows]=useState([])
  const {run,feedback}=useTask()
  return <details onToggle={e=>{
    if(e.currentTarget.open)run(async()=>{
      const data=await apiRequest('/v1/notifications/user/'+user.id+'?size=50')
      setRows(data.content.filter(n=>n.notificationType==='DOCTOR_APPLICATION'))
    })
  }}>
    <summary className="cursor-pointer font-semibold text-teal-800">Recent doctor notifications</summary>
    {feedback||(!rows.length?<p>No recent updates.</p>:rows.map(n=><p className="mt-2" key={n.id}>{date(n.createdAt)} - {n.messageBody}</p>))}
  </details>
}

function Field({label,name,type='text',optional=false,...attrs}){
  const props={name,id:'doctor-'+name,className:control,required:!optional,...attrs}
  return <div className="min-w-0 font-semibold">
    <label htmlFor={props.id}>{label}{optional?' (optional)':''}</label>
    {type==='password'?<div className="relative"><PasswordInput label={label} autoComplete="new-password" {...props}/></div>:
      type==='textarea'?<textarea {...props}/>:<input type={type} {...props}/>}
  </div>
}
function Badge({value}){
  return <span className={'inline-flex rounded-full px-3 py-1 text-xs font-bold '+(
    ['APPROVED','ACTIVE'].includes(value)?'bg-teal-100 text-teal-900':
    ['SUSPENDED','REJECTED','INACTIVE'].includes(value)?'bg-red-50 text-red-800':'bg-amber-50 text-amber-900')}>{labels[value]}</span>
}
function Shell({children,step}){
  return <div className="min-h-screen bg-slate-50"><Navbar/><main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
    <header className="rounded-3xl bg-gradient-to-r from-[#123B70] to-teal-700 p-6 text-white sm:p-8">
      <Stethoscope size={32}/><h1 className="mt-3 text-3xl font-extrabold">{step===1?'Register as Doctor':'Doctor Onboarding'}</h1>
      <ol className="mt-6 grid grid-cols-3 gap-2 text-xs font-semibold">{['Account','Application','Review'].map((item,i)=>
        <li className={'border-t-4 pt-2 '+(i<step?'border-teal-300':'border-white/25')} key={item}>{i+1}. {item}</li>)}</ol>
    </header>{children}
  </main><Footer/></div>
}
export function DoctorRegistration({token}){
  const [done,setDone]=useState(false)
  const {busy,run,feedback}=useTask()
  function submit(e){
    e.preventDefault()
    const account=Object.fromEntries(new FormData(e.currentTarget))
    run(async()=>{
      const issue=passwordIssue(account.password,account.confirmation)
      if(issue)throw Error(issue)
      await apiRequest(path,{method:'POST',skipAuth:true,body:{...account,token:token||null}})
      setDone(true)
    })
  }
  return <Shell step={1}>{done?<section className={panel+' '+stack}>
    <h2 className={title}>Verify your email</h2><p>Open your latest MADEASI verification link. Confirm with the same account, then sign in to complete your doctor profile.</p>
    <Link className={primary+' inline-block'} to="/login" state={{staff:true}}>Sign in to continue</Link></section>:
    <form className={panel+' '+stack} onSubmit={submit}>
      <h2 className={title}>{token?'Accept hospital invitation':'Create your doctor account'}</h2>
      <p>{token?'Use the email address that received this invitation. ':''}You’ll need email confirmation, professional review and hospital approval before accepting appointments.</p>
      <div className={grid}>
        <Field name="name" label="Full name" minLength={2} maxLength={150} autoComplete="name"/>
        <Field name="mobile" label="Mobile number" type="tel" pattern="([+]91)?[6-9][0-9]{9}" placeholder="10-digit Indian mobile"/>
        <div className="sm:col-span-2"><Field name="email" type="email" label="Email address" autoComplete="email"/></div>
        <Field name="password" label="Password" type="password"/><Field name="confirmation" label="Confirm password" type="password"/>
      </div>
      <p className="text-xs">{guidance}</p>{feedback}
      <button disabled={busy} className={primary}>{token?'Accept invitation':'Create doctor account'}</button>
      <Link className="ml-4 font-bold text-teal-800" to="/login">Sign in</Link>
    </form>}</Shell>
}

function HospitalChoice({invitation,saved}){
  const [q,setQ]=useState(''),[city,setCity]=useState('')
  const [options,setOptions]=useState(null),[error,setError]=useState('')
  const [chosen,setChosen]=useState(invitation?.hospital_id||saved?.hospitalId||'')
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    let active=true
    apiRequest(path+'/hospitals')
      .then(list=>{if(active)setOptions(list)})
      .catch(e=>{if(active)setError(message(e))})
    return ()=>{active=false}
  },[attempt])
  const list=eligibleChoices(options||[],city,q,invitation?.hospital_id)
  const selected=list.find(h=>String(h.id)===String(chosen))
  const cities=[...new Set(options?.map(h=>h.city.trim()))].sort()
  return <div id="hospital-choice" className="min-w-0 space-y-4 rounded-2xl border border-teal-100 bg-teal-50/40 p-4">
    {invitation?<p>Invitation · {invitation.name} · {invitation.message}</p>:<div className={grid}>
      <label className="min-w-0 font-semibold">Location
        <select className={control} value={city} onChange={e=>{setCity(e.target.value);setChosen('')}}>
          <option value="">All locations</option>
          {cities.map(name=><option key={name}>{name}</option>)}
        </select>
      </label>
      <label className="min-w-0 font-semibold">Search by name or location
        <input type="search" className={control} value={q} placeholder="Hospital, locality or PIN code"
          onChange={e=>{setQ(e.target.value);setChosen('')}}/>
      </label>
    </div>}
    {error?<p role="alert" className="text-red-800">{error} <button type="button" className={secondary}
      onClick={()=>{setError('');retry(attempt+1)}}>Try again</button></p>:!options?<p role="status">Loading approved hospitals…</p>:<>
      {chosen&&!selected&&<p role="alert">This hospital is no longer available for association.</p>}
      {!list.length?<p role="status">{invitation?'Contact the inviting hospital to check its status.':
        'No eligible hospitals found. Try another location or search term. Your saved profile will be here when you return.'}</p>:
        <p role="status" className="font-semibold text-teal-800">{list.length} eligible {list.length===1?'hospital':'hospitals'}{city?' in '+city:''}</p>}
    </>}
    <label className="block min-w-0 font-semibold">Approved hospital
      <select required className={control+' max-w-full truncate'} name="hospitalId" value={selected?.id||''}
        onChange={e=>setChosen(e.target.value)}>
        {!invitation||!selected?<option value="">Select a hospital</option>:null}
        {list.map(h=><option key={h.id} value={h.id}>{h.name} · {h.locality||h.city}</option>)}
      </select>
    </label>
    {selected&&<article className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="text-base font-bold text-[#123B70]"><Building2 size={18} className="mr-2 inline text-teal-700"/>{selected.name}</h4>
      <p>{[selected.address_line,selected.city,selected.state,selected.pincode].filter(Boolean).join(', ')}</p>
      <p className="text-slate-600">{selected.hospital_type.replaceAll('_',' ')}{selected.opening_hours?' · '+selected.opening_hours+' IST':''}</p>
      <p><strong>Departments</strong> · {selected.departments||'Contact the hospital for details'}</p>
      {selected.is_demo&&<p className="font-medium text-amber-800">Demonstration only · Use synthetic information and documents.</p>}
    </article>}
  </div>
}

function Hours({schedule,prefix='site'}){
  const hours=schedule?.week[0]?.hours
  return <>
    <div className="grid gap-3 sm:grid-cols-3">
      <Field id={prefix+'-start'} label="Start (IST)" type="time" name="start" defaultValue={hours?.start.slice(0,5)||'09:00'}/>
      <Field id={prefix+'-end'} label="End (IST)" type="time" name="end" defaultValue={hours?.end.slice(0,5)||'17:00'}/>
      <Field id={prefix+'-minutes'} label="Minutes per visit" type="number" name="minutes" min={5} max={240} defaultValue={hours?.minutes||30}/>
    </div>
    <fieldset><legend className="mb-2 font-bold">Working days</legend><div className="flex flex-wrap gap-3">
      {days.map((d,i)=><label key={d}><input type="checkbox" name="day" value={i+1} defaultChecked={schedule?schedule.week.some(w=>w.day===i+1):i<5}/> {d}</label>)}
    </div></fieldset>
    <fieldset><legend className="mb-2 font-bold">Appointment types</legend><div className="flex flex-wrap gap-3">
      {Object.entries(visitNames).map(([key,name])=><label key={key}><input type="checkbox" name="types" value={key}
        defaultChecked={schedule?schedule.types.includes(key):key==='REGULAR_OPD'}/> {name}</label>)}
    </div></fieldset>
  </>
}
function Site({invitation,saved}){
  return <section className={stack}>
    <h3 className={title}><Building2 className="mr-2 inline"/>Hospital &amp; consultation</h3>
    <HospitalChoice invitation={invitation} saved={saved}/>
    <div className={grid}>
      <Field name="department" label="Department" maxLength={120} defaultValue={saved?.department||invitation?.department}/>
      <Field name="fee" label="Consultation fee (INR)" type="number" min={0} step=".01" defaultValue={saved?.fee}/>
    </div>
    <Hours schedule={saved?.schedule}/>
  </section>
}

function ApplicationForm({item,reload}){
  const {busy,run,feedback}=useTask()
  const site=item.sites[0],invite=item.invitation[0],draft=item.draft
  const reviewing=item.status==='APPROVED'
  const steps=site?['profile','documents']:['profile','hospital','documents']
  const [step,setStep]=useState(()=>resumeStep(item))
  const index=steps.indexOf(step)
  const names={profile:'Professional profile',hospital:'Hospital & consultation',documents:'Documents'}
  const profile=reviewing||step==='profile'
  const final=reviewing||step==='documents'

  function submit(e){
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    run(async()=>{
      const details={...draft}
      if(profile){
        for(const name of ['registration','authority','year','qualification','specialization','additional','experience','biography','languages','services','conditions'])
          details[name]=form.get(name)
      }
      if(step==='hospital')details.site=siteFrom(form)
      if(!final){
        await apiRequest(path+'/mine/draft?revision='+item.revision,{method:'PUT',body:details})
        await reload()
        window.scrollTo({top:0,behavior:'instant'})
        return
      }
      const data=new FormData()
      const photo=form.get('photo')
      if(photo.size){
        if(photo.size>1048576)throw Error('Use a photo up to 1 MB.')
        details.photo=await new Promise((resolve,reject)=>{
          const reader=new FileReader()
          reader.onerror=()=>reject(Error('Cannot read photo.'))
          reader.onload=()=>resolve(reader.result)
          reader.readAsDataURL(photo)
        })
      }
      for(const name of Object.keys(documents)){
        const file=form.get('doc-'+name)
        if(file.size>5242880)throw Error('Each file must be 5 MB or smaller.')
        if(file.size)data.set(name,file)
      }
      data.set('details',new Blob([JSON.stringify(details)],{type:'application/json'}))
      if(!window.confirm(item.status==='APPROVED'?'Submit for a new review? Operations and new bookings will pause at all hospitals.':'Submit your application for review?'))return
      await apiRequest(path+'/mine?revision='+item.revision,{method:'PUT',body:data})
      await reload()
      window.scrollTo({top:0,behavior:'instant'})
    })
  }

  return <form onSubmit={submit} className={stack}>
    {!reviewing&&<div className="space-y-2">
      <div className="flex justify-between gap-2 font-semibold text-teal-800">
        <span>Step {index+1} of {steps.length}</span>
        {draft&&<span>Saved draft</span>}
      </div>
      <ol className="flex gap-2 text-xs">
        {steps.map((name,i)=><li key={name} aria-current={step===name?'step':undefined}
          className={'flex-1 border-t-4 pt-2 '+(i<=index?'border-teal-600 font-bold text-[#123B70]':'border-slate-200')}>{names[name]}</li>)}
      </ol>
      {final?<p>Review your details below. Files are only uploaded when you submit.</p>:
        <p>Save this step to continue here or resume the next step after signing in again.</p>}
    </div>}
    {profile&&<>
    <h2 className={title}>Professional profile</h2>
    <div className={grid}>
      <Field name="registration" label="Medical registration number" minLength={4} maxLength={100} defaultValue={draft?.registration ?? item.registration}/>
      <Field name="authority" label="Medical council or authority" maxLength={150} defaultValue={draft?.authority ?? item.authority}/>
      <Field name="year" label="Registration year" type="number" min={1900} max={currentYear} defaultValue={draft?.year ?? item.registered_year}/>
      <Field name="experience" label="Years of experience" type="number" min={0} max={80} defaultValue={draft?.experience ?? site?.experience_years}/>
      <Field name="qualification" label="Qualifications" placeholder="MBBS, MD" maxLength={200} defaultValue={draft?.qualification ?? site?.qualification}/>
      <Field name="specialization" label="Primary specialization" maxLength={120} defaultValue={draft?.specialization ?? (site?.specialization||invite?.specialization)}/>
      <Field name="additional" label="Additional specializations" optional maxLength={250} defaultValue={draft?.additional ?? item.additional}/>
      <Field name="languages" label="Languages spoken" maxLength={250} defaultValue={draft?.languages ?? site?.languages}/>
      <Field name="conditions" label="Conditions treated" maxLength={500} defaultValue={draft?.conditions ?? site?.conditions_treated}/>
      <Field name="services" label="Services offered" maxLength={500} defaultValue={draft?.services ?? item.services}/>
    </div>
    <Field name="biography" type="textarea" label="Professional biography" maxLength={2000} defaultValue={draft?.biography ?? site?.biography}/>
    </>}
    {step==='hospital'&&<Site invitation={invite} saved={draft?.site}/>}
    {final&&<>
      {draft&&<div className="rounded-xl bg-slate-50 p-4">
        <strong>{draft.qualification} · {draft.specialization}</strong>
        <p>{draft.authority} · {draft.registration} · {draft.year}</p>
        {draft.site&&<p>{item.draftHospital} · {draft.site.department} · ₹{draft.site.fee}</p>}
      </div>}
    <Field name="photo" type="file" label="Profile photo · JPG or PNG up to 1 MB" optional accept="image/jpeg,image/png"/>
    <h3 className={title}><FileCheck2 className="mr-2 inline"/>Private documents</h3>
    <p>PDF, JPG or PNG · 5 MB each. Include a specialization certificate for additional specialties. Previous versions stay on file.</p>
    <div className={grid}>{Object.entries(documents).map(([key,label])=>
      <Field key={key} name={'doc-'+key} type="file" label={label} accept="application/pdf,image/jpeg,image/png"
        optional={!['registration','degree'].includes(key)||item.documents.some(d=>d.kind===key)}/>)}</div>
    </>}
    {feedback}
    <div className="flex flex-wrap gap-3">
      {index>0&&<button type="button" disabled={busy} className={secondary}
        onClick={()=>{setStep(steps[index-1]);window.scrollTo({top:0,behavior:'instant'})}}>Back</button>}
      <button type="submit" className={primary} disabled={busy}>
        {final?(site?'Resubmit for review':'Submit application'):'Save and continue'}
      </button>
    </div>
  </form>
}

function Evidence({item}){
  const {run,feedback,busy}=useTask()
  function download(doc){
    run(async()=>{
      const blob=await apiRequest(path+'/documents/'+doc.id,{download:true})
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download='evidence-'+doc.id+'.'+doc.media_type.split('/')[1]
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),1000)
    })
  }
  return <div className={stack}>
    <h3 className="font-bold">Submitted documents · {item.documents.length}</h3>
    {item.documents.map(doc=><button key={doc.id} className="block text-left text-teal-800 hover:underline" disabled={busy} onClick={()=>download(doc)}>
      <Download className="mr-2 inline" size={16}/>{documents[doc.kind]} · revision {doc.revision} · {date(doc.uploaded_at)}</button>)}
    {feedback}
    <details><summary className="cursor-pointer font-bold">Review &amp; association history</summary>
      {item.history.map((event,i)=><p key={i} className="mt-3 border-l-2 border-teal-500 pl-3">
        {date(event.created_at)} · {event.role} #{event.actor_id} · {event.hospital} {labels[event.status]}<br/>{event.reason}</p>)}
    </details>
  </div>
}
function Join({reload}){
  const {run,feedback,busy}=useTask()
  return <details><summary className="cursor-pointer font-bold text-teal-800">Request another hospital</summary>
    <form className={stack+' mt-4'} onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget
      run(async()=>{
        await apiRequest(path+'/sites',{method:'POST',body:siteFrom(new FormData(form))})
        form.reset()
        await reload()
      },'Request submitted.')
    }}><Site/>{feedback}<button disabled={busy} className={primary}>Request association</button></form>
  </details>
}
function Progress({item,reload}){
  const last=item.history.find(h=>!h.hospital)
  const waiting=item.sites.some(s=>['REQUESTED','PENDING_APPROVAL'].includes(s.association_status))
  return <section className={panel+' '+stack}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className={title}>{item.full_name}</h2><Badge value={item.status}/>
    </div>
    {item.status!=='DRAFT'&&<div role="status" className="space-y-1 rounded-xl bg-slate-50 p-3">
      <p><strong>Professional review</strong> · {labels[item.status]}</p>
      {last&&<p>{last.reason} · {date(last.created_at)}</p>}
      {waiting&&<p>Hospital approval is pending. Your hospital administrator reviews this separately.</p>}
      {!item.selected&&<p>Doctor tools require professional approval and an active hospital association.</p>}
    </div>}
    {item.sites.map(s=><div key={s.id} className="border-l-4 border-teal-500 pl-3">
      <strong>{s.name}</strong> · {s.department} <Badge value={s.association_status}/>
      <p>{s.operational?'Doctor access enabled':'Operations pending or paused'} · ₹{s.consultation_fee}</p>
      <p>{item.history.find(h=>h.hospital===s.name)?.reason}</p>
    </div>)}
    {item.status==='DRAFT'&&<p>Email verified. Have your registration and degree certificates ready for the final step.</p>}
    {item.sites.length>0&&<Evidence item={item}/>}
    {['DRAFT','CHANGES_REQUESTED'].includes(item.status)&&<ApplicationForm key={item.revision} item={item} reload={reload}/>}
    {item.status==='APPROVED'&&<details><summary className="cursor-pointer font-bold text-teal-800">Update credentials &amp; request re-verification</summary>
      <ApplicationForm item={item} reload={reload}/></details>}
    {['APPROVED','UNDER_REVIEW','PENDING_VERIFICATION'].includes(item.status)&&<Join reload={reload}/>}
  </section>
}

export function DoctorAccess(){
  const {user}=useAuth()
  return accounts && !beta && user?.role==='DOCTOR'
    ? <DoctorGate key={user.id}/> : <Outlet/>
}

export function DoctorOnboarding(){
  const {item,reload}=useOutletContext()
  return <Shell step={['DRAFT','CHANGES_REQUESTED'].includes(item.status)?2:3}>
    {item.status?<Progress item={item} reload={reload}/>:<p>No active hospital listing. Contact your hospital administrator.</p>}
    <button className={secondary} onClick={reload}>Refresh status</button>
  </Shell>
}

function DoctorGate(){
  const {pathname}=useLocation()
  const [item,setItem]=useState(),[error,setError]=useState('')
  const sequence=useRef(0)
  async function reload(){
    const current=++sequence.current
    try{
      const data=await apiRequest(path+'/mine')
      if(current!==sequence.current)return
      const active=data.sites.filter(s=>s.operational===true)
      const selected=active.find(s=>String(s.id)===sessionStorage.getItem('doctorSite'))||active[0]
      if(selected)sessionStorage.setItem('doctorSite',selected.id)
      else sessionStorage.removeItem('doctorSite')
      setItem({...data,selected,active})
      setError('')
    }catch(e){if(current===sequence.current)setError(message(e))}
  }
  const refresh=useEffectEvent(reload)
  const invalidate=useEffectEvent(()=>{sequence.current++})
  useEffect(()=>{
    const load=()=>refresh()
    load()
    const stop=onRefresh(dashboard,load)
    return ()=>{invalidate();stop()}
  },[])
  if(error||!item)return <main className="p-8 text-center text-[#123B70]">
    {error?<button onClick={reload}>{error} · Retry</button>:<p role="status">Checking doctor access…</p>}
  </main>
  const destination=doctorDestination(!!item.selected,pathname)
  if(pathname!==destination)return <Navigate replace to={destination}/>
  if(!item.selected)return <Outlet context={{item,reload}}/>
  const progress=item.status&&<Progress item={item} reload={reload}/>
  const application=<div className="mt-5 space-y-3">
    {item.active.length>1&&<label>Working hospital<select className={control} value={item.selected.id}
      onChange={e=>{sessionStorage.setItem('doctorSite',e.target.value);reload()}}>
      {item.active.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
    {progress&&<details><summary className="cursor-pointer font-bold text-teal-800">Professional review &amp; hospitals</summary>{progress}</details>}
  </div>
  return <Outlet key={item.selected.id} context={application}/>
}

function SiteSummary({site}){
  const schedule=JSON.parse(site.schedule)
  return <div className="space-y-1">
    <p>{site.name} · {site.department} · ₹{site.consultation_fee} · {site.is_available?'Accepting visits when active':'Availability paused'}</p>
    <p>{schedule?.week.map(({day,hours:h})=>days[day-1]+' '+h.start.slice(0,5)+'–'+h.end.slice(0,5)+' ('+h.minutes+' min)').join(', ')||'No weekly hours saved'}</p>
    <p>{schedule?.types.map(t=>visitNames[t]).join(' · ')}</p>
  </div>
}
function Review({item,load}){
  const {busy,run,feedback}=useTask()
  const first=item.sites[0]
  return <article className={stack+' rounded-2xl border border-teal-200 p-4'}>
    <h3 className={title}>{item.full_name} <Badge value={item.status}/></h3>
    <p>{item.email} · {item.phone}</p>
    <p>{item.authority} · {item.registration} · {item.registered_year}</p>
    {first&&<>
      <p><strong>{first.qualification} · {first.specialization} {item.additional}</strong> · {first.experience_years} years</p>
      <p>{first.biography} · {first.languages}</p><p>{first.conditions_treated} · {item.services}</p>
      {item.sites.map(site=><div key={site.id}><Badge value={site.association_status}/><SiteSummary site={site}/></div>)}
      <p>Submitted {date(item.submitted_at)} · Updated {date(item.updated_at)}</p>
    </>}
    <Evidence item={item}/>
    {decisions[item.status]&&<form className={stack} onSubmit={e=>{
      e.preventDefault()
      const status=e.nativeEvent.submitter.value,reason=e.currentTarget.elements.reason.value
      if(!window.confirm(labels[status]+' — confirm this decision?'))return
      run(async()=>{
        await apiRequest(path+'/'+item.user_id+'/decision',{method:'POST',body:{revision:item.revision,status,reason}})
        await load(item.user_id)
      },'Decision recorded.')
    }}>
      <Field name="reason" type="textarea" label="Decision reason or correction instructions" maxLength={1000}/>
      <div className="flex flex-wrap gap-2">{decisions[item.status].map(status=>
        <button key={status} value={status} disabled={busy} className={status==='REJECTED'?secondary:primary}>
          {status==='APPROVED'&&item.status==='SUSPENDED'?'Reactivate':({UNDER_REVIEW:'Start review',APPROVED:'Approve',CHANGES_REQUESTED:'Request changes',REJECTED:'Reject',SUSPENDED:'Suspend'})[status]}</button>)}</div>
    </form>}{feedback}
  </article>
}
export function DoctorReviews(){
  const [rows,setRows]=useState([]),[item,setItem]=useState(),[query,setQuery]=useState(''),[page,setPage]=useState(0)
  const {run,busy,feedback}=useTask()
  async function load(id,params=query,index=page){
    const data=await apiRequest(path+'?page='+index+'&'+params)
    setRows(data);setPage(index);setQuery(params)
    setItem(id?await apiRequest(path+'/'+id):null)
  }
  const initial=useEffectEvent(()=>run(()=>load()))
  useEffect(()=>{initial()},[])
  return <section className={panel+' '+stack+' mt-6'}>
    <h2 className={title}>Doctor Applications</h2>
    <AdminNotices/>
    <p>Review submitted evidence for MADEASI. Approval records an internal decision only.</p>
    <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={e=>{
      e.preventDefault()
      const filter=new URLSearchParams(new FormData(e.currentTarget)).toString()
      run(()=>load(null,filter,0))
    }}>
      {Object.entries({q:'Name or registration number',specialization:'Specialization',hospital:'Hospital',city:'City'}).map(([name,label])=>
        <label key={name}>{label}<input name={name} className={control}/></label>)}
      <label>Status<select className={control} name="status"><option value="">All applications</option>
        {Object.keys(labels).slice(0,7).map(key=><option key={key} value={key}>{labels[key]}</option>)}</select></label>
      <button className={primary+' self-end'} disabled={busy}>Search applications</button>
    </form>
    {feedback}
    {item&&<Review key={item.user_id+'-'+item.revision} item={item} load={load}/>}
    {!busy&&!rows.length&&<p>No matching applications.</p>}
    {rows.map(r=><div key={r.user_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
      <div><strong>{r.full_name} · {r.registration}</strong><p>{r.specialization} · {r.hospital}</p></div>
      <Badge value={r.status}/><button className={secondary} disabled={busy} onClick={()=>run(()=>load(r.user_id))}>Review doctor</button>
    </div>)}
    {page>0&&<button className={secondary} onClick={()=>run(()=>load(null,query,page-1))}>Previous</button>}
    {rows.length===25&&<button className={secondary} onClick={()=>run(()=>load(null,query,page+1))}>Next</button>}
  </section>
}

function Assignment({site,route,reload,visits}){
  const [edit,setEdit]=useState(false)
  const {run,busy,feedback}=useTask()
  const actions={REQUESTED:['ACTIVE','REJECTED'],PENDING_APPROVAL:['ACTIVE','REJECTED'],ACTIVE:['SETTINGS','INACTIVE'],INACTIVE:['ACTIVE']}
  function submit(e){
    e.preventDefault()
    const form=new FormData(e.currentTarget),status=e.nativeEvent.submitter.value
    if(!window.confirm(status==='INACTIVE'?'Stop new visits? Upcoming appointments will remain and patients will be notified.':'Confirm this hospital decision?'))return
    run(async()=>{
      const body={status,revision:site.association_revision,reason:form.get('reason'),fee:Number(form.get('fee')),department:form.get('department')}
      if(edit)body.schedule=siteFrom(form,JSON.parse(site.schedule)).schedule
      await apiRequest(route+'/'+site.id,{method:'PUT',body})
      await reload()
    },'Hospital listing updated.')
  }
  return <details className="rounded-xl bg-slate-50 p-4">
    <summary className="cursor-pointer font-semibold">{site.full_name} · {site.specialization} <Badge value={site.association_status}/> Professional review <Badge value={site.verification}/></summary>
    <div className={stack+' mt-4'}>
      <SiteSummary site={site}/>
      <p>{site.upcoming} upcoming visits. Review affected visits in the appointment list before cancelling.</p>
      {visits.map(v=><form key={v.id} className="flex flex-wrap items-end gap-2" onSubmit={e=>{
        e.preventDefault()
        const reason=e.currentTarget.elements.reason.value
        if(window.confirm('Confirm cancellation of visit #'+v.id+' and notify the patient?'))run(async()=>{
          await apiRequest(route+'/'+site.id+'/visits/'+v.id+'/cancel',{method:'POST',body:{reason,revision:site.association_revision}})
          await reload()
        },'Visit cancelled and patient notified.')
      }}>
        <Field id={'visit-'+v.id} label={'Visit #'+v.id+' on '+v.appointment_date+' '+(v.slot_time||'')+' - patient-facing reason'} name="reason" maxLength={500}/>
        <button disabled={busy} className={secondary}>Cancel visit</button>
      </form>)}
      {actions[site.association_status]&&<form onSubmit={submit} className={stack}>
        <div className={grid}>
          <Field id={'department-'+site.id} name="department" label="Department" maxLength={120} defaultValue={site.department}/>
          <Field id={'fee-'+site.id} name="fee" label="Fee (INR)" type="number" min={0} step=".01" defaultValue={site.consultation_fee}/>
        </div>
        <label><input type="checkbox" checked={edit} onChange={e=>setEdit(e.target.checked)}/> Replace weekly hours, breaks and visit types</label>
        {edit&&<Hours prefix={site.id} schedule={JSON.parse(site.schedule)}/>}
        <Field id={'reason-'+site.id} name="reason" label="Reason for change" maxLength={500}/>
        <div className="flex flex-wrap gap-2">
          {actions[site.association_status].map(action=><button className={secondary} key={action} value={action} disabled={busy}>
            {({ACTIVE:site.association_status==='INACTIVE'?'Reactivate':'Approve association',REJECTED:'Reject association',SETTINGS:'Save settings',INACTIVE:'Deactivate'})[action]}</button>)}
        </div>
      </form>}
      {feedback}
    </div>
  </details>
}
export function DoctorManagement({hospital}){
  const route=path+'/hospitals/'+hospital
  const [roster,setRoster]=useState(),[query,setQuery]=useState(''),[filter,setFilter]=useState('')
  const {run,feedback,busy}=useTask()
  async function reload(){setRoster(await apiRequest(route))}
  const initial=useEffectEvent(()=>run(reload))
  const refresh=useEffectEvent(()=>reload().catch(()=>setRoster(null)))
  useEffect(()=>{initial();return onRefresh(dashboard,()=>refresh())},[route])
  function invite(e){
    e.preventDefault()
    const form=e.currentTarget
    run(async()=>{
      await apiRequest(route+'/invite',{method:'POST',body:Object.fromEntries(new FormData(form))})
      form.reset()
      await reload()
    },'Invitation created. Links expire in 48 hours.')
  }
  const matches=roster&&[...roster.invitations,...roster.sites].filter(s=>
    [s.full_name,s.department,s.specialization].join(' ').toLowerCase().includes(query.toLowerCase())&&
    (!filter||s.association_status===filter||(filter==='WAITING'&&['PENDING_VERIFICATION','UNDER_REVIEW','CHANGES_REQUESTED'].includes(s.verification))))
  return <section className={panel+' '+stack+' mt-6'}>
    <h2 className={title}>Doctors Management</h2>
    <AdminNotices/>
    <details><summary className={primary+' inline-block cursor-pointer'}>Invite Doctor</summary>
      <form className={stack+' mt-4'} onSubmit={invite}>
        <div className={grid}>
          <Field name="name" label="Doctor name" maxLength={150}/><Field name="email" label="Doctor email" type="email"/>
          <Field name="department" label="Department" maxLength={120}/><Field name="specialization" label="Specialization" maxLength={120}/>
        </div>
        <Field name="message" label="Invitation message" type="textarea" optional maxLength={500}/>
        <button disabled={busy} className={primary}>Send invitation</button>
      </form>
    </details>
    {feedback}
    <div className={grid}>
      <label>Search doctors<input className={control} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label>Association<select className={control} value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">All doctors</option><option value="WAITING">Awaiting professional verification</option>
        {['INVITED','REQUESTED','PENDING_APPROVAL','ACTIVE','INACTIVE','REJECTED'].map(k=><option key={k} value={k}>{labels[k]}</option>)}
      </select></label>
    </div>
    {matches?.map(s=>s.association_status==='INVITED'?<p key={'i'+s.id}>{s.full_name} <Badge value="INVITED"/> Expires {date(s.expires_at)}</p>:
      <Assignment key={s.id+'-'+s.association_revision} site={s} route={route} reload={reload} visits={roster.affected.filter(v=>v.doctor_id===s.id)}/>)}
    {!matches?.length&&!busy&&<p>{roster?'No matching doctors.':'Doctor management requires an approved hospital.'}</p>}
    <button className={secondary} onClick={()=>run(reload)}>Refresh doctors</button>
  </section>
}
