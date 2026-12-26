import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { panel, primary, secondary } from './doctor'
import { Field } from './LabShared'
import { grid, title, useLab, post, errorStyle } from './useLab'

function Toggle({name,value,children}) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={value}/>{children}</label>
}

export default function LabSettings({hospital}) {
  const base='/admin/'+hospital
  const {data,error,refresh}=useLab(base)
  const [test,setTest]=useState({})
  const [message,setMessage]=useState('')
  const [secret,setSecret]=useState('')
  const [busy,setBusy]=useState(false)
  const lab=data?.settings[0]
  function save(path,method) {
    return async e=>{
      e.preventDefault()
      const form=e.currentTarget
      const body=Object.fromEntries(new FormData(form))
      for (const key of ['active','sample','canVerify','checked']) if (form.elements[key]) body[key]=Boolean(body[key])
      if (path==='/catalog') {
        body.minutes=Number(body.minutes)
        body.id=test.id
      }
      setBusy(true)
      try {
        const result=await post(base+path,body,method)
        if (result?.temporaryPassword) {
          setSecret(result.temporaryPassword)
          form.reset()
        }
        if (path==='/catalog') {setTest({}); form.reset()}
        setMessage('Changes saved.')
        refresh()
      } catch (err) {setMessage(err.message)}
      finally {setBusy(false)}
    }
  }
  return <details className={panel+' mt-5 space-y-5'}>
    <summary className={title+' cursor-pointer'}><FlaskConical size={18} className="mr-2 inline text-teal-700"/>Laboratory Management</summary>
    {error && <p role="alert" className={errorStyle}>{error}</p>}
    {!data && !error && <p role="status">Loading settings…</p>}
    {message && <p role="status" className={message==='Changes saved.'?'font-bold text-teal-700':errorStyle}>{message}</p>}
    {data && <fieldset disabled={busy} className="min-w-0 space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(data.counts).map(([k,v])=>
        <div key={k} className="rounded-xl bg-slate-50 p-3 capitalize">{k}<strong className="block text-xl text-[#123B70]">{v}</strong></div>)}</div>
      <form className={grid} onSubmit={save('','PUT')} key={lab?.hospital_id}>
        {['name','location','contact','hours'].map((k,i)=><Field key={k} caption={['Laboratory name','Location','Contact information','Operating hours'][i]} name={k} value={lab?.[k]} required/>)}
        <Toggle name="active" value={lab?.active}>Enable internal laboratory services</Toggle>
        <button className={primary}>Save laboratory</button>
      </form>
      {lab && <>
        <h3 className={title}>Diagnostic test catalog</h3>
        {data.catalog.map(t=><div key={t.id} className="flex flex-wrap items-center justify-between gap-2">
          <span>{t.name} · {t.category} · {t.minutes} min · {t.active?'Active':'Inactive'}</span>
          <button className={secondary} onClick={()=>setTest(t)}>Edit test</button>
        </div>)}
        <form key={test.id || 'new'} onSubmit={save('/catalog','POST')} className={grid+' rounded-xl bg-slate-50 p-4'}>
          <Field caption="Test name" name="name" required value={test.name}/>
          <Field caption="Category" name="category" required value={test.category}/>
          <Field caption="Turnaround in minutes" name="minutes" type="number" min="1" max="525600" required value={test.minutes}/>
          <Field caption="Description" name="description" value={test.description}/>
          <Field caption="Preparation instructions" name="preparation" value={test.preparation}/>
          <Toggle name="sample" value={test.sample}>Sample required</Toggle>
          <Toggle name="active" value={test.active ?? true}>Available to doctors</Toggle>
          <button className={primary}>{test.id?'Save test':'Add test'}</button>
          {test.id && <button className={secondary} type="button" onClick={()=>setTest({})}>Cancel edit</button>}
        </form>
        <h3 className={title}>Laboratory technicians</h3>
        <form onSubmit={save('/staff','POST')} className={grid}>
          <Field name="fullName" caption="Technician name" required/>
          <Field name="email" caption="Work email" type="email" required/>
          <Field name="phone" caption="Mobile number" required/>
          <button className={primary} disabled={!!secret}>Create technician</button>
        </form>
        {secret && <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-4">
          <p>Temporary password · Shown once · Expires in 24 hours</p><code className="block wrap-anywhere">{secret}</code>
          <button className={secondary} onClick={()=>setSecret('')}>I saved the password</button>
        </div>}
        {data.staff.map(s=><form key={s.id+'-'+s.is_active+'-'+s.can_verify} className={grid+' border-t border-slate-200 pt-4'} onSubmit={save('/staff/'+s.id,'PUT')}>
          <div className="wrap-anywhere"><strong>{s.full_name}</strong><p>{s.email} · {s.is_active?s.must_change_password?'Password change required':'Active':'Suspended'}</p></div>
          <Toggle name="active" value={s.is_active}>Account active</Toggle>
          <Toggle name="canVerify" value={s.can_verify}>May verify and release reports</Toggle>
          <Field name="qualification" caption="Professional qualification and registration" value={s.qualification}/>
          <Toggle name="checked">I verified the professional credentials and scope of practice</Toggle>
          <button className={secondary}>Save staff access</button>
        </form>)}
      </>}
    </fieldset>}
  </details>
}
