import { useRef, useState } from 'react'
import { Download, FileCheck2, Pill, Plus, Printer, Trash2 } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { primary,secondary,control,panel,todayIST } from './doctor'
import { visitPath } from './medical'
import { adviceFields,doseFields,medicineFields,prescriptionList,previewPlan,readPlan } from './prescription'

const heading='text-lg font-extrabold text-[#123B70]'
const actions='flex flex-wrap items-center gap-2'
const grid='grid min-w-0 gap-3 sm:grid-cols-2'
const label='min-w-0 text-sm font-semibold text-slate-700'
const stamp=value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST'

function Visit({visit}){
  if(!visit)return null
  return <div className={grid+' rounded-xl bg-slate-50 p-4'}>
    <div><h5 className="font-bold text-[#123B70]">{visit.patient}{visit.age > 0 ? ` · ${visit.age} years` : ''}</h5>
      <p>Health ID · {visit.healthId}</p>
      <p>Appointment #{visit.appointment} · Consultation #{visit.appointment}</p>
      <p>{visit.date}</p></div>
    <div><h5 className="font-bold text-[#123B70]">{visit.doctor} · {visit.qualification}</h5>
      <p>{visit.specialization} · Reg. {visit.registration}</p>
      <p>{visit.hospital} · {visit.address}</p></div>
  </div>
}

function Medicine({row,index,onRemove}){
  const input=(key)=>{
    const [title,maxLength]=medicineFields[key]
    const props={className:control,defaultValue:row[key]||'',maxLength,name:'rx-'+index+'-'+key}
    return <label key={key} className={label+(key==='instructions'?' sm:col-span-full':'')}>
      {title}{doseFields.includes(key)?' *':''}
      {key==='instructions'?<textarea rows={2} {...props}/>:<input {...props}/>}
    </label>
  }
  return <fieldset className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4">
    <input name="rx-row" type="hidden" value={index}/>
    <div className="mb-3 flex items-center justify-between">
      <h5 className="font-bold text-[#123B70]">Medicine {index+1}</h5>
      <button className="flex items-center gap-1 p-2 text-sm font-bold text-red-700" type="button" onClick={onRemove}>
        <Trash2 size={15}/> Remove medicine</button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {['name','strength','form','dose','frequency'].map(input)}
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>Duration *
          <input className={control} name={'rx-'+index+'-duration'} defaultValue={row.duration??''} type="number" min="1" max="999"/></label>
        <label className={label}>Unit *
          <select className={control} name={'rx-'+index+'-unit'} defaultValue={row.unit||''}>
            <option value="">Select</option>{['hours','days','weeks','months'].map(u=><option key={u}>{u}</option>)}</select></label>
      </div>
      {['morning','afternoon','evening'].map(input)}
      <label className={label}>Food instructions
        <select className={control} name={'rx-'+index+'-food'} defaultValue={row.food||''}>
          <option value="">Select if applicable</option>
          {['Before food','After food','With food','Not applicable'].map(t=><option key={t}>{t}</option>)}
        </select></label>
      {input('instructions')}
    </div>
  </fieldset>
}

export function PrescriptionForm({initial,visit,revising=false,onChange}){
  const [enabled,setEnabled]=useState(Boolean(initial||revising))
  const [rows,setRows]=useState(()=>initial?.medicines.map((value,key)=>({value,key}))||[])
  const next=useRef(rows.length)
  function update(list){setRows(list);onChange?.()}
  return <section id="rx-form" className="min-w-0 space-y-4 rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className={heading}><Pill className="mr-2 inline text-teal-700" size={20}/>Digital Prescription</h4>
      {!revising&&<button type="button" className={secondary} onClick={()=>{
        if(enabled&&!window.confirm('Remove this prescription from the draft? Save the consultation to keep this change.'))return
        if(enabled)update([])
        setEnabled(!enabled);onChange?.()
      }}>{enabled?'Remove prescription':'Create prescription'}</button>}
    </div>
    {!enabled?<p>Optional. You can complete this visit without a prescription.</p>:<>
      <input type="hidden" name="rx-enabled" value="yes"/>
      <Visit visit={visit}/>
      <p className="text-sm">Enter medicines manually or provide instructions only. Complete fields marked * before issue.</p>
      {rows.map(({value,key},index)=><Medicine row={value} key={key} index={index}
        onRemove={()=>{if(window.confirm('Remove this medicine?'))update(rows.filter(r=>r.key!==key))}}/>)}
      <button className={secondary} type="button" disabled={rows.length>=30}
        onClick={()=>update([...rows,{key:next.current++,value:{}}])}><Plus className="mr-1 inline" size={16}/>Add medicine</button>
      <h5 className="font-bold text-[#123B70]">Prescription instructions</h5>
      {!revising&&<p>The diagnosis, general advice and follow-up date carry over from this visit. Enter a different value below to change the prescription only.</p>}
      <div className={grid}>
        {Object.entries(adviceFields).map(([key,title])=><label className={label} key={key}>{title}{key==='diagnosis'&&revising?' *':''}
          <textarea name={'rx-'+key} defaultValue={initial?.[key]||''} rows={2} className={control}
            placeholder={!revising&&['diagnosis','advice'].includes(key)?'Use consultation entry':''}
            maxLength={['diagnosis','advice'].includes(key)?2000:1000}/>
        </label>)}
        <label className={label}>Prescription follow-up date
          <input type="date" min={todayIST()} defaultValue={initial?.followUpDate||''} className={control} name="rx-followUpDate"/></label>
      </div>
    </>}
  </section>
}

function Status({status}){
  const active=status==='ISSUED'||status==='DRAFT'
  return <span className={'rounded-lg px-3 py-1 text-xs font-bold '+(active?'bg-teal-50 text-teal-800':'bg-red-50 text-red-800')}>
    {status}{active?'':' · Do not use'}</span>
}

export function PrescriptionView({plan,visit,rx}){
  return <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm wrap-anywhere">
    <div className={actions}>
      <h4 className={heading}>{rx?'RX-'+visit.appointment+' · Version '+rx.version:'Prescription preview'}</h4>
      <Status status={rx?.status||'DRAFT'}/>
    </div>
    {rx&&<p>Issued {stamp(rx.issued)}</p>}
    {rx?.closed&&<p className="rounded-xl bg-red-50 p-3 text-red-900">{stamp(rx.closed)} · {rx.reason}</p>}
    <Visit visit={visit}/>
    <p className="whitespace-pre-wrap"><strong>Diagnosis summary</strong> · {plan.diagnosis}</p>
    {plan.medicines.length?<ol className="divide-y divide-slate-200 rounded-xl border border-slate-200">
      {plan.medicines.map((m,i)=><li key={i} className="space-y-2 p-4">
        <h5 className="font-bold text-[#123B70]">{i+1}. {m.name} · {m.strength} · {m.form}</h5>
        <p>{m.dose} · {m.frequency} · {m.duration} {m.unit}{m.food?' · '+m.food:''}</p>
        <div className={actions}>{['morning','afternoon','evening'].map(key=>m[key]&&
          <span key={key} className="rounded-lg bg-teal-50 px-2 py-1 text-teal-900">
            <b className="capitalize">{key}</b> {m[key]}</span>)}</div>
        {m.instructions&&<p className="whitespace-pre-wrap">{m.instructions}</p>}
      </li>)}
    </ol>:<p>No medicines prescribed.</p>}
    <dl className={grid}>
      {Object.entries(adviceFields).map(([key,title])=>key!=='diagnosis'&&plan[key]&&<div key={key}>
        <dt className="text-xs font-bold text-slate-500">{title}</dt><dd className="whitespace-pre-wrap">{plan[key]}</dd>
      </div>)}
      {plan.followUpDate&&<div><dt className="text-xs font-bold text-slate-500">Follow-up</dt><dd>{plan.followUpDate}</dd></div>}
    </dl>
    <p className="text-xs text-slate-600">MADEASI doctor attribution is not a legally certified electronic signature.</p>
  </article>
}

export function PrescriptionChanges({id}){
  const path=visitPath+id+'/prescription'
  const [current,setCurrent]=useState()
  const [mode,setMode]=useState('')
  const [error,setError]=useState('')
  const [review,setReview]=useState()
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  async function load(){
    setBusy(true);setError('')
    try{setCurrent(await apiRequest(path+'-status'))}
    catch{setError('Unable to verify prescription status.')}finally{setBusy(false)}
  }
  function prepare(e){
    e.preventDefault()
    setError('')
    const form=new FormData(e.currentTarget)
    try{
      const reason=form.get('rx-reason').trim()
      if(!reason)throw Error('Enter the reason for this change.')
      const replacement=mode==='revise'?previewPlan(readPlan(form)):undefined
      setReview({reason,replacement})
    }catch(err){setError(err.message)}
  }
  async function commit(){
    if(!window.confirm(mode==='revise'?'Issue the replacement and retire the current version?':'Cancel the current prescription? This cannot be undone.'))return
    setBusy(true);setError('')
    try{
      await apiRequest(path+'/'+mode+'?version='+current.version,{method:'POST',body:review})
      setNotice(mode==='revise'?'Replacement issued.':'Prescription cancelled.')
      setMode('');setReview(null);setCurrent(null)
      await load()
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <details className="w-full min-w-0" onToggle={e=>{if(e.currentTarget.open&&!mode&&!busy)load()}}>
    <summary className="cursor-pointer font-bold text-teal-800">Manage prescription</summary>
    <div className="mt-3 space-y-3">
      {busy&&<p role="status">Checking prescription…</p>}
      {notice&&<p role="status">{notice}</p>}
      {current&&<p>Appointment #{id} · {current.status==='NONE'?'No prescription issued':'Version '+current.version+' · '+current.status}</p>}
      {current?.status==='ISSUED'&&!mode&&!busy&&<div className={actions}>
        <button className={secondary} onClick={()=>{setMode('revise');setNotice('')}}>Revise prescription</button>
        <button className={secondary} onClick={()=>{setMode('cancel');setNotice('')}}>Cancel prescription</button>
      </div>}
      {mode&&<>
        <form hidden={!!review} onSubmit={prepare}>
          <div className="space-y-3">
            {mode==='revise'&&<>
              <p>Enter the complete replacement for this appointment. Earlier versions remain on file. Reading past prescriptions requires visit-specific patient consent.</p>
              <PrescriptionForm revising/>
            </>}
            <label className="block font-semibold">Reason for {mode==='revise'?'revision':'cancellation'} · Patient-visible
              <textarea name="rx-reason" className={control} maxLength={500} required/></label>
            <button disabled={busy} className={primary}>Review change</button>
          </div>
        </form>
        {review&&<div className="space-y-3">
          {review.replacement&&<PrescriptionView plan={review.replacement}/>}
          <p>Reason · {review.reason}</p>
          <div className={actions}>
            <button className={secondary} disabled={busy} onClick={()=>setReview(null)}>Edit change</button>
            <button className={primary} disabled={busy} onClick={commit}>{mode==='revise'?'Issue replacement':'Confirm cancellation'}</button>
          </div>
        </div>}
        <button className={secondary} disabled={busy} onClick={()=>{setMode('');setReview(null);setError('')}}>Discard change</button>
      </>}
      {error&&<p role="alert" className="text-red-800">{error}</p>}
    </div>
  </details>
}

export function PdfActions({rx, fetchPdf, onReady, disabled=false}){
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(false)
  async function pdf(print){
    if(pending.current || disabled)return
    pending.current=true
    setBusy(true);setError('')
    // Keep the browser's PDF viewer in its own tab, away from the patient dashboard.
    const viewer=print?window.open('about:blank','_blank'):null
    try{
      if(print){
        if(!viewer)throw Error()
        viewer.opener=null
        viewer.document.body.textContent='Preparing PDF… Use the print control in the PDF viewer.'
      }
      const blob=fetchPdf ? await fetchPdf(print) : await apiRequest(visitPath+'prescriptions/'+rx.id+'/pdf',{download:true})
      if(blob.type!=='application/pdf')throw Error()
      const url=URL.createObjectURL(blob)
      if(print){
        setTimeout(()=>URL.revokeObjectURL(url),60000)
        viewer.location.replace(url)
      }else{
        const link=document.createElement('a')
        link.href=url;link.download='MADEASI-prescription-v'+rx.version+'.pdf'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(url),5000)
      }
      onReady?.()
    }catch{
      viewer?.close()
      setError(print?'Could not open the print view. Allow pop-ups or download and print the PDF.':'Could not open this PDF. Refresh your prescriptions and try again.')
    }
    finally{pending.current=false;setBusy(false)}
  }
  return <div className={actions}>
    <button className={primary} disabled={disabled||busy} onClick={()=>pdf(false)}><Download size={15} className="mr-2 inline"/>{fetchPdf?'Download prescription PDF':'Download PDF'}</button>
    <button className={secondary} disabled={disabled||busy} onClick={()=>pdf(true)}><Printer size={15} className="mr-2 inline"/>Print prescription</button>
    <span className="text-xs text-slate-600">Print from the PDF viewer in a new tab.</span>
    {busy&&<span role="status">Preparing PDF…</span>}
    {error&&<span role="alert" className="text-red-800">{error}</span>}
  </div>
}

export function MyPrescriptions({history,children}){
  const [filters,setFilters]=useState({})
  const records=history.value?.records||[]
  const list=prescriptionList(records,filters)
  const all=prescriptionList(records)
  function field(key){
    return {className:control,value:filters[key]||'',name:'prescription-'+key,onChange:e=>setFilters({...filters,[key]:e.target.value})}
  }
  return <section id="prescriptions" className={panel+' mt-8 scroll-mt-20 space-y-4 wrap-anywhere text-slate-700'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#123B70]">
        <FileCheck2 className="text-teal-700"/>My Prescriptions</h2>
      <button className={secondary} onClick={history.refresh}>Refresh prescriptions</button>
    </div>
    {history.error?<p role="alert">Unable to refresh prescriptions. Please retry.</p>:!history.value?<p role="status">Loading prescriptions…</p>:
      !all.length?<p className="rounded-xl bg-slate-50 p-5">No prescriptions yet. Your doctor may complete a visit without issuing one.</p>:<>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className={label}>Search prescriptions<input type="search" placeholder="Medicine, doctor or reference" {...field('q')}/></label>
        {['hospital','doctor'].map(key=><label className={label} key={key}>{key==='hospital'?'Hospital':'Doctor'}
          <select {...field(key)}><option value="">All</option>
            {[...new Set(all.map(x=>x.rx.document.visit[key]))].sort().map(name=><option key={name}>{name}</option>)}
          </select></label>)}
        <label className={label}>Issued from<input type="date" {...field('from')}/></label>
        <label className={label}>Issued through<input type="date" min={filters.from} {...field('to')}/></label>
        <button className={secondary+' self-end'} onClick={()=>setFilters({})}>Clear prescription filters</button>
      </div>
      <p role="status">{list.length} {list.length===1?'version':'versions'} · Latest first</p>
      {!list.length&&<p>No prescriptions match these filters.</p>}
      {list.map(({rx,record})=>{
        const {visit,plan}=rx.document
        return <details key={rx.id} className="rounded-xl border border-slate-200 p-4">
          <summary className="cursor-pointer font-bold text-[#123B70]">
            RX-{visit.appointment} · Version {rx.version} · {stamp(rx.issued)} <Status status={rx.status}/>
            <span className="mt-2 block font-medium">{visit.doctor} · {visit.hospital}</span>
          </summary>
          <div className="mt-4 space-y-3">
            <PrescriptionView rx={rx} visit={visit} plan={plan}/>
            <PdfActions rx={rx}/>
            <details className="rounded-xl bg-slate-50 p-4">
              <summary className="cursor-pointer font-bold text-teal-800">Associated consultation</summary>
              {children(record)}
            </details>
          </div>
        </details>
      })}
    </>}
  </section>
}
