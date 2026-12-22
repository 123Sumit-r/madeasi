import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, MapPin, ShieldCheck, Files, Check, ArrowRight, Download, Clock3 } from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import PasswordInput from './PasswordInput'
import { guidance, passwordIssue } from './policy'
import { apiRequest } from '../services/apiClient'
import { dashboard, onRefresh } from '../services/live'

const route = '/v1/hospital-applications'
const panel = 'mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7 wrap-anywhere'
const title = 'text-xl font-extrabold tracking-tight text-[#123B70]'
const input = 'mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-100 focus:outline-none'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition disabled:opacity-50 '
const primary = button+'bg-[#123B70] text-white hover:bg-blue-900'
const secondary = button+'border border-slate-300 bg-white text-[#123B70] hover:bg-slate-50'
const grid = 'grid gap-4 sm:grid-cols-2'
const labels = {
  DRAFT:'Draft saved', PENDING_VERIFICATION:'Verification pending', UNDER_REVIEW:'Under review',
  CHANGES_REQUESTED:'Corrections required', APPROVED:'Application approved', REJECTED:'Application rejected',
  SUSPENDED:'Hospital suspended',
}
const documents = {certificate:'Registration certificate', licence:'Hospital licence', authorization:'Representative authorization',
  support1:'Supporting document 1',support2:'Supporting document 2',support3:'Supporting document 3'}
const types = {GOVERNMENT:'Government',PRIVATE:'Private',MULTI_SPECIALTY:'Multi-specialty',CLINIC:'Clinic',DIAGNOSTIC_CENTER:'Diagnostic centre'}
const sections = [
  ['Hospital',Building2,[
    ['name','Hospital name','text',{maxLength:200,minLength:2}],['hospitalType','Hospital type','select'],
    ['registration','Registration or licence number','text',{minLength:4,maxLength:100,placeholder:'Include at least one digit'}],
    ['established','Establishment year','number',{min:1000,max:new Date().getFullYear()}],
    ['description','Hospital description','textarea',{maxLength:3000}],
    ['departments','Available departments','text',{maxLength:2000,placeholder:'Cardiology, General medicine'}],
    ['opens','Opening time (IST)','time'],['closes','Closing time (IST)','time'],['emergency','24-hour emergency service available','checkbox'],
  ]],
  ['Location & contact',MapPin,[
    ['state','State'],['city','City'],['locality','Locality or sector'],['pin','PIN code','text',{inputMode:'numeric',pattern:'[1-9][0-9]{5}'}],
    ['address','Complete address','textarea',{maxLength:700}],
    ['latitude','Latitude','number',{min:-90,max:90,step:'any'}],['longitude','Longitude','number',{min:-180,max:180,step:'any'}],
    ['email','Official hospital email','email'],['phone','Hospital contact number','tel',{pattern:'[+]?[0-9]{10,15}'}],
    ['website','Official website','url',{placeholder:'https://'}],
  ]],
  ['Administrator',ShieldCheck,[
    ['representative','Full name'],['adminEmail','Sign-in email','email'],['mobile','Mobile number','tel',{pattern:'([+]91)?[6-9][0-9]{9}',placeholder:'10-digit Indian mobile'}],
    ['password','Password','password'],['confirmation','Confirm password','password'],
  ]],
  ['Documents',Files,[]],
]
const editable = ['email','phone','website','description','opens','closes','emergency']
const credentials = ['adminEmail','mobile','password','confirmation']
const when = time => time ? new Date(time).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}) : 'Not submitted'
const message = error => error.status===429 ? 'Too many requests. Try again in 15 minutes.' :
  error.status===409 ? 'Registration number, address or account already exists. Check your details or sign in.' :
  error.validationErrors ? Object.entries(error.validationErrors).map(([key,value])=>key+' '+value).join(' · ') : error.message

function Field({ field:[name,label,type='text',attrs], values, update }) {
  const optional = ['website','latitude','longitude','emergency'].includes(name)
  const props = {name,id:'app-'+name,required:!optional,className:input,value:values[name]??'',onChange:e=>update(name,e.target.value),...attrs}
  if(type==='checkbox') return <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
    <input name={name} type="checkbox" className="size-4 accent-teal-700" checked={!!values[name]} onChange={e=>update(name,e.target.checked)}/>{label}</label>
  return <div className={'min-w-0 '+(type==='textarea'||['departments','representative','website'].includes(name)?'sm:col-span-2':'')}>
    <label htmlFor={props.id} className="text-sm font-semibold text-slate-700">{label}{optional?' (optional)':''}</label>
    {type==='select'?<select {...props}><option value="">Select type</option>{Object.entries(types).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>:
      type==='textarea'?<textarea rows={2} {...props}/>:
      type==='password'?<div className="relative"><PasswordInput {...props} label={label} autoComplete="new-password"/></div>:
      <input type={type} {...props}/>}
  </div>
}

function ApplicationForm({record,done}) {
  const [values,setValues] = useState(record||{emergency:false})
  const [step,setStep] = useState(0)
  const [files,setFiles] = useState({})
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const top = useRef(null)
  const approved = record?.status==='APPROVED'
  const steps = approved ? [['Public profile',Building2,sections.flatMap(s=>s[2]).filter(([k])=>editable.includes(k))]] : sections
  const [heading,,fields] = steps[step]
  const change = next => {
    setError('')
    setStep(next)
    top.current.scrollIntoView({block:'start'})
  }
  async function submit(e) {
    e.preventDefault()
    if(busy)return
    setError('')
    const draft = e.nativeEvent.submitter?.value==='draft'
    if (!approved && step===0 && values.opens===values.closes) return setError('Enter different opening and closing times.')
    if (step===1 && Boolean(String(values.latitude??''))!==Boolean(String(values.longitude??''))) return setError('Provide both coordinates or leave both blank.')
    if (step===2 && !record) {
      const issue = passwordIssue(values.password,values.confirmation)
      if(issue)return setError(issue)
    }
    if(step<steps.length-1) return change(step+1)
    if (!draft && !approved && Object.keys(documents).slice(0,3).some(k=>!files[k]&&!record?.documents.some(d=>d.kind===k)))
      return setError('Attach all three required documents before submitting.')
    if(!window.confirm(approved?'Save changes to your public listing?':draft?'Create your account and save a draft?':'Submit this application for review? You can edit it again if corrections are requested.'))return
    setBusy(true)
    try {
      const body = new FormData()
      const json = data => new Blob([JSON.stringify(data)],{type:'application/json'})
      const details = Object.fromEntries(sections.flatMap(s=>s[2]).filter(([k])=>!credentials.includes(k)).map(([k])=>[k,values[k]??'']))
      for(const k of ['latitude','longitude']) details[k]=details[k]===''?null:Number(details[k])
      body.append('details',json(details))
      if(!record)body.append('account',json(Object.fromEntries(credentials.map(k=>[k,values[k]]))))
      for(const [key,file] of Object.entries(files))if(file)body.append(key,file)
      await apiRequest(route+(record?'/mine?revision='+record.revision:'?draft='+draft),{method:record?'PUT':'POST',body,skipAuth:!record})
      await done(draft)
    } catch(err){setError(message(err))} finally{setBusy(false)}
  }
  return <div ref={top} className="scroll-mt-24">
    {!approved && <ol className="my-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {steps.map(([name,Icon],i)=><li key={name} className={'flex items-center gap-2 rounded-xl p-3 text-xs font-bold sm:text-sm '+(i===step?'bg-[#123B70] text-white':i<step?'bg-teal-50 text-teal-800':'bg-slate-100 text-slate-500')}>
        {i<step?<Check size={18}/>:<Icon size={18} className="shrink-0"/>}{name}</li>)}
    </ol>}
    <form onSubmit={submit} className="space-y-5">
      <h2 className={title}>{heading}</h2>
      {step===2 && !record && <p className="text-sm text-slate-600">Use your own email for verification and sign-in. {guidance}</p>}
      {step===3 && <><p className="text-sm text-slate-600">Upload a static PDF, JPG or PNG up to 5 MB each. Only you and system reviewers can download these files. Use synthetic documents for local testing.</p>
        <div className={grid}>{Object.entries(documents).map(([key,label],i)=>{
          const existing=record?.documents.some(d=>d.kind===key)
          return <label key={key} className="min-w-0 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-sm font-semibold">{label}{i>2?' (optional)':''}
            <input name={key} type="file" accept=".jpg,.jpeg,.png,.pdf" className="mt-2 block w-full text-xs font-normal file:mr-2 file:rounded-lg file:bg-teal-100 file:p-2 file:font-semibold file:text-teal-900"
              onChange={e=>{
                const file=e.target.files[0]
                const invalid=file?.size>5242880
                if(invalid)e.target.value=''
                setError(invalid?'Choose a file up to 5 MB.':'')
                setFiles({...files,[key]:invalid?null:file})
              }}/>
            <span className="text-xs text-teal-700">{files[key]?'Ready to upload':existing?'On file · choose a replacement if needed':''}</span>
          </label>
        })}</div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" required className="mt-1"/>I am authorized to represent {values.name} and confirm the information is accurate.</label></>}
      <div className={grid}>{fields.filter(([k])=>!record||!credentials.includes(k)).map(f=><Field key={f[0]} field={f} values={values} update={(k,v)=>setValues({...values,[k]:v})}/>)}</div>
      {error&&<p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        {step>0&&<button className={secondary+' mr-auto'} type="button" disabled={busy} onClick={()=>change(step-1)}>Back</button>}
        {!record&&step===3&&<button className={secondary} value="draft" disabled={busy}>Save draft</button>}
        <button className={primary} disabled={busy}>{busy?'Saving…':approved?'Save profile':step<3?'Continue':record?.status==='CHANGES_REQUESTED'?'Resubmit application':'Submit application'} <ArrowRight size={16}/></button>
      </div>
    </form>
  </div>
}

function Page({children}) {
  return <div className="min-h-screen bg-slate-50 text-[#123B70]"><Navbar/>
    <main className="mx-auto min-h-[75vh] max-w-4xl px-4 py-8 sm:py-12">{children}</main><Footer/></div>
}

export function HospitalRegistration() {
  const [saved,setSaved]=useState('')
  return <Page><Link to="/login" className="text-sm font-bold text-teal-700">← Back to sign in</Link>
    <div className={panel}>
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-teal-700">MADEASI · Hospital network</p>
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{saved||'Register Your Hospital'}</h1>
      {saved?<><p role="status" className="my-5">Verification pending. Sign in and verify your administrator email to track your application. Only approved hospitals appear in patient search.</p>
        <Link to="/login" className={primary}>Sign in</Link></>:<>
        <p className="mt-2 text-sm text-slate-600">Apply as an authorized representative. You’ll need a registration certificate, licence and letter of authorization.</p>
        <ApplicationForm done={draft=>{setSaved(draft?'Draft saved':'Application submitted');window.scrollTo(0,0)}}/></>}
    </div></Page>
}

function Record({item,admin=false}) {
  const [error,setError]=useState('')
  async function download(kind) {
    try {
      setError('')
      const blob=await apiRequest(route+'/'+item.id+'/documents/'+kind,{download:true})
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download=kind+'.'+blob.type.split('/')[1]
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    } catch(err){setError(message(err))}
  }
  return <div className="space-y-5 text-sm text-slate-700">
    <div className="rounded-2xl bg-teal-50 p-4 text-teal-950">
      <p className="font-bold">{labels[item.status]} · {when(item.status_at)}</p>
      <p className="mt-1">{item.history[0]?.reason}</p>
      <p className="mt-2 text-xs">Submitted {when(item.submitted_at)} · {item.verified?'Email verified':'Email verification pending'}{!item.accountActive?' · Account disabled':''}</p>
    </div>
    {admin&&<dl className="grid gap-3 sm:grid-cols-3">{sections.flatMap(s=>s[2]).filter(([k])=>!['password','confirmation'].includes(k)).map(([k,label])=>
      <div key={k}><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd>{k==='emergency'?item[k]?'Yes':'No':k==='hospitalType'?types[item[k]]:item[k]===''?'—':item[k]??'—'}</dd></div>)}</dl>}
    <div><h3 className="mb-2 font-bold">Private documents</h3>
      {item.documents.length?<div className="flex flex-wrap gap-2">{item.documents.map(d=>
        <button key={d.kind} className={secondary} onClick={()=>download(d.kind)}><Download size={15}/>{documents[d.kind]} · {Math.ceil(d.size/1024)} KB</button>)}</div>:'No documents uploaded.'}
      {error&&<p role="alert">{error}</p>}
    </div>
    <details open={!admin}><summary className="cursor-pointer font-bold">{admin?'Status history':'Notifications'}</summary>
      {(admin?item.history:item.notices).map((row,i)=><div key={i} className="mt-3 flex items-start gap-2">
        <Clock3 size={16} className="mt-0.5 shrink-0 text-teal-600"/><div>
          <span className="text-xs text-slate-500">{when(row.changed_at||row.created_at)}{admin?' · User #'+row.actor_id:''}</span>
          <p>{admin?labels[row.status]+' · '+row.reason:row.message_body}</p>
        </div></div>)}
    </details>
  </div>
}

export function HospitalAccess({Operations}) {
  const [item,setItem]=useState()
  const [error,setError]=useState('')
  const [saved,setSaved]=useState('')
  const seq=useRef(0)
  async function refresh(){
    const current=++seq.current
    try {
      const value=await apiRequest(route+'/mine')
      if(current===seq.current){setItem(value);setError('')}
    }catch(e){if(current===seq.current)setError(message(e))}
  }
  useEffect(()=>{
    const timer=setTimeout(refresh,0)
    const stop=onRefresh(dashboard,refresh)
    return ()=>{clearTimeout(timer);stop()}
  },[])
  if(error||!item)return <Page><p role="status">{error||'Checking application status…'}</p>{error&&<button className={secondary} onClick={refresh}>Retry</button>}</Page>
  if(!item.id)return <Operations/>
  const form=<ApplicationForm key={item.revision} record={item} done={async()=>{
    await refresh()
    setSaved(item.status==='APPROVED'?'Profile updated.':'Application submitted.')
  }}/>
  const notice=saved&&<p className="my-4 font-semibold text-teal-800" role="status">{saved}</p>
  if(item.status==='APPROVED')return <Operations application={<section className={panel}>
    <h2 className={title}>Application approved</h2>{notice}
    <details className="mt-3"><summary className="cursor-pointer text-sm font-bold text-teal-700">Edit hospital information & consultation hours</summary>{form}</details>
    <details className="mt-3"><summary className="cursor-pointer text-sm font-bold text-teal-700">Documents & notifications</summary><Record item={item}/></details>
  </section>}/>
  return <Page><p className="text-sm font-bold uppercase tracking-wider text-teal-700">Hospital application</p>
    <h1 className="mt-2 text-3xl font-extrabold wrap-anywhere">{item.name}</h1>
    <section className={panel}>{notice}<Record item={item}/>
      {['DRAFT','CHANGES_REQUESTED'].includes(item.status)?form:
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm">{item.status==='SUSPENDED'?'New bookings are paused. Contact the system administrator to coordinate existing appointments.':
          item.status==='REJECTED'?'Contact the system administrator if you have questions about this decision.':'We’ll notify you here when the review progresses. Hospital operations unlock after approval.'}</p>}
    </section></Page>
}

const actions={
  PENDING_VERIFICATION:[['UNDER_REVIEW','Start review']],
  UNDER_REVIEW:[['APPROVED','Approve'],['CHANGES_REQUESTED','Request corrections'],['REJECTED','Reject']],
  APPROVED:[['SUSPENDED','Suspend']], SUSPENDED:[['APPROVED','Reactivate']],
}
export function HospitalReviews(){
  const [rows,setRows]=useState()
  const [item,setItem]=useState()
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  const [busy,setBusy]=useState(false)
  const [filters,setFilters]=useState({name:'',city:'',status:''})
  const [reason,setReason]=useState('')
  const request=useRef(0)
  async function load(id,query=filters) {
    const current=++request.current
    setBusy(true)
    setError('')
    try {
      const result=await apiRequest(route+(id?'/'+id:'?'+new URLSearchParams(query)))
      if(current!==request.current)return
      if(id){setItem(result);setReason('')}
      else{setItem(null);setRows(result)}
    }catch(e){if(current===request.current)setError(message(e))}
    finally{if(current===request.current)setBusy(false)}
  }
  useEffect(()=>{
    const timer=setTimeout(()=>load(null,{}),0)
    return ()=>clearTimeout(timer)
  },[])
  async function decide(e){
    e.preventDefault()
    const status=e.nativeEvent.submitter.value
    const action=actions[item.status].find(([s])=>s===status)[1]
    if(!window.confirm(action+' · '+item.name+'? The representative will receive your note.'))return
    setBusy(true)
    setSuccess('')
    try{
      await apiRequest(route+'/'+item.id+'/decision',{method:'POST',body:{status,reason,revision:item.revision}})
      setSuccess('Decision recorded. The representative has been notified.')
      await load(item.id)
    }catch(err){setError(message(err))}finally{setBusy(false)}
  }
  async function cancelVisit(visit){
    const note=window.prompt('After coordinating with the patient, enter a cancellation reason for their in-app notification.')
    if(!note?.trim()||!window.confirm('Cancel appointment #'+visit.id+' and notify the patient?'))return
    setBusy(true)
    setSuccess('')
    try {
      await apiRequest(route+'/'+item.id+'/visits/'+visit.id+'/cancel',{method:'POST',body:{revision:item.revision,reason:note}})
      setSuccess('Visit cancelled. The patient has been notified.')
      await load(item.id)
    }catch(err){setError(message(err))}finally{setBusy(false)}
  }
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className={title}>Hospital Applications</h2>
      <button className={secondary} disabled={busy} onClick={()=>{setSuccess('');load(null)}}>{item?'← Applications':'Refresh'}</button>
    </div>
    {error&&<p className="my-3 text-red-700" role="alert">{error}</p>}
    {success&&<p className="my-3 text-teal-800" role="status">{success}</p>}
    {busy&&<p className="my-3" role="status">Loading…</p>}
    {!item?<><form className="my-5 grid items-end gap-3 text-sm font-semibold sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]" onSubmit={e=>{e.preventDefault();load(null)}}>
      {['name','city'].map(k=><label key={k}>{k==='city'?'City':'Hospital name'}<input className={input} type="search" value={filters[k]} onChange={e=>setFilters({...filters,[k]:e.target.value})}/></label>)}
      <label>Status<select className={input} value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})}>
        <option value="">All statuses</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button className={primary} disabled={busy}>Filter</button></form>
      {!rows?.length&&!busy&&!error&&<p className="text-sm text-slate-600">No applications found. New submissions will appear here.</p>}
      {rows?.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 text-sm">
        <div><p className="font-bold">{row.name} · {row.city}</p><p className="text-xs text-slate-500">{when(row.status_at)}</p></div>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">{labels[row.status]}</span>
        <button className={secondary} disabled={busy} onClick={()=>load(row.id)}>Review application</button>
      </div>)}</>:<div className="mt-5 space-y-5">
      <h3 className={title}>{item.name}</h3><Record item={item} admin/>
      {item.visits.length>0&&<div className="rounded-xl bg-amber-50 p-4 text-sm">
        <h4 className="font-bold">Open appointments ({item.visits.length})</h4>
        <p>Suspension preserves these reservations. Coordinate with the care team and patient before cancelling any visit. In-progress consultations remain with the care team.</p>
        {item.visits.map(v=><div key={v.id} className="mt-2 flex flex-wrap items-center justify-between gap-2">
          #{v.id} · {v.appointment_date} {v.slot_time} · {v.status}
          {item.status==='SUSPENDED'&&v.status!=='IN_CONSULTATION'&&<button className={secondary} disabled={busy} onClick={()=>cancelVisit(v)}>Cancel visit</button>}
        </div>)}
      </div>}
      {actions[item.status]&&<form onSubmit={decide} className="space-y-3 border-t border-slate-200 pt-4">
        <label className="text-sm font-bold">Review note for the applicant (required)
          <textarea className={input} value={reason} onChange={e=>setReason(e.target.value)} required maxLength={1000} placeholder="Explain your decision or list the corrections needed."/></label>
        <div className="flex flex-wrap gap-2">{actions[item.status].map(([status,label])=>
          <button key={status} value={status} disabled={busy||!reason.trim()||(status!=='SUSPENDED'&&(!item.verified||!item.accountActive))}
            className={status==='REJECTED'||status==='SUSPENDED'?button+'bg-red-700 text-white':status==='CHANGES_REQUESTED'?secondary:primary}>{label}</button>)}</div>
      </form>}
    </div>}
  </section>
}
