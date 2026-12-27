import { useEffect, useState } from 'react'
import { QueueSettings } from './QueueSettings'
import { readSettings } from './queue'
import { apiRequest } from '../services/apiClient'
import { dashboard, onRefresh } from '../services/live'
import { control, panel, primary, secondary } from './doctor'

export default function ReceptionSettings({ hospital }) {
  const base = '/v1/hospital-admin/' + hospital
  const [staff,setStaff] = useState([])
  const [policy,setPolicy] = useState()
  const [stats,setStats] = useState()
  const [error,setError] = useState('')
  const [secret,setSecret] = useState()
  const [email,setEmail] = useState(false)
  const [busy,setBusy] = useState(false)

  useEffect(()=>{
    let active=true
    const failed=e=>{ if(active) setError(e.message) }
    const refresh=()=>apiRequest(base+'/statistics').then(data=>{ if(active) setStats(data) }).catch(failed)
    apiRequest(base+'/policy').then(data=>{ if(active) setPolicy(data) }).catch(failed)
    apiRequest(base+'/receptionists').then(data=>{ if(active) setStaff(data) }).catch(failed)
    refresh()
    const stop=onRefresh(dashboard,refresh)
    return ()=>{ active=false; stop() }
  },[base])

  async function change(path,method,body,form) {
    if(busy || secret) return
    setError('')
    setBusy(true)
    try {
      const result=await apiRequest(base+path,{method,body})
      if(result.temporaryPassword) {
        setSecret({ email:result.email || result.receptionist.email, value:result.temporaryPassword,
          mail:result.mailDispatched })
        form?.reset()
      }
      if(path==='/policy') setPolicy(result)
      else setStaff(await apiRequest(base+'/receptionists'))
    } catch(e) { setError(e.message) }
    finally { setBusy(false) }
  }

  function save(e) {
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const minutes=key=>data.get(key)==='' ? null : Number(data.get(key))
    let queue
    try { queue=readSettings(data) } catch(error) { setError(error.message); return }
    change('/policy','PUT',{queue,lateArrivalGraceMins:minutes('grace'),noShowCutoffMins:minutes('cutoff'),
      allowLateCheckIn:data.has('allow'),releaseNoShowSlot:data.has('release')})
  }

  return <section className={panel+' mt-5 space-y-4 text-slate-800'}>
    <h2 className="text-lg font-bold text-[#123B70]">Reception &amp; queue</h2>
    {stats && <p aria-live="polite">Today · {stats.onlineAppointments} online · {stats.walkInAppointments} walk-ins · {stats.waitingCount} waiting · {stats.calledCount} called · {stats.inConsultationCount} in consultation · {stats.consultationCompletedCount} awaiting departure · {stats.completedVisitsCount} complete · {stats.noShowCount} no-shows</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {secret && <div role="alert" className="space-y-3 rounded-xl bg-amber-50 p-4 wrap-anywhere">
      <strong>Temporary password for {secret.email}</strong>
      <p>Share privately. This password is shown once and must be changed at sign-in.</p>
      <code className="block select-all text-lg">{secret.value}</code>
      {secret.mail!==undefined && email && <p>{secret.mail?'Recovery email requested.':'Email unavailable. Use the temporary password.'}</p>}
      <button className={primary} onClick={()=>setSecret(null)}>Dismiss password</button>
    </div>}
    <details><summary className="cursor-pointer font-bold text-teal-800">Receptionists ({staff.length})</summary>
      <fieldset disabled={busy || !!secret}>
        <form className="my-4 grid items-end gap-3 md:grid-cols-4" onSubmit={e=>{
          e.preventDefault()
          change('/receptionists','POST',Object.fromEntries(new FormData(e.currentTarget)),e.currentTarget)
        }}>
          <label>Full name<input required minLength={2} name="fullName" className={control}/></label>
          <label>Email<input required type="email" name="email" className={control}/></label>
          <label>Mobile<input required type="tel" name="phone" minLength={7} maxLength={20} className={control}/></label>
          <button className={primary}>Create &amp; activate</button>
        </form>
        <label><input type="checkbox" checked={email} onChange={e=>setEmail(e.target.checked)}/> Also request a recovery link on reset when email is enabled</label>
        {staff.map(r=><div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3" key={r.id}>
          <div className="mr-auto wrap-anywhere"><strong>{r.fullName}</strong> · {r.email}
            <p>{!r.isActive?'Suspended':r.mustChangePassword?'Password change required':'Active'} · {r.recentActionsCount} recorded actions</p>
          </div>
          <button className={secondary} onClick={()=>change('/receptionists/'+r.id+'/status','PATCH',{active:!r.isActive})}>{r.isActive?'Suspend':'Reactivate'}</button>
          <button className={secondary} disabled={!r.isActive} onClick={()=>{
            if(window.confirm('Reset access and sign out '+r.fullName+'?'))
              change('/receptionists/'+r.id+'/reset-access','POST',{sendEmailNotice:email})
          }}>Reset password</button>
        </div>)}
      </fieldset>
    </details>
    {policy && <details><summary className="cursor-pointer font-bold text-teal-800">Queue settings · Late arrivals and no-shows</summary>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
        <p className="sm:col-span-2">Leave minutes blank for manual review. Reception confirms every no-show.</p>
        <label>Late arrival grace (minutes)<input className={control} name="grace" type="number" min="0" max="240" defaultValue={policy.lateArrivalGraceMins??''} placeholder="Manual review"/></label>
        <label>No-show cutoff (minutes)<input className={control} name="cutoff" type="number" min="0" max="480" defaultValue={policy.noShowCutoffMins??''} placeholder="Manual review"/></label>
        <label><input type="checkbox" name="allow" defaultChecked={policy.allowLateCheckIn}/> Allow check-in after grace period</label>
        <label><input type="checkbox" name="release" defaultChecked={policy.releaseNoShowSlot}/> Release no-show slots</label>
        <QueueSettings value={policy.queue || {}}/>
        <button className={primary} disabled={busy || !!secret}>Save settings</button>
        {policy.updatedAt && <span role="status">Saved {new Date(policy.updatedAt).toLocaleString()}</span>}
      </form>
    </details>}
  </section>
}
