import { useEffect, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { control, panel, secondary, todayIST } from './doctor'

const path = '/v1/doctors/me/emergency-leave'
const danger = 'inline-flex items-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50'
const initial = () => ({ date: todayIST(), full: true, start: '09:00', end: '17:00', reason: '' })
const period = leave => leave.date + ' · ' + (leave.start ? leave.start.slice(0,5) + '–' + leave.end.slice(0,5) + ' IST' : 'Full day')

export default function EmergencyLeave({ refreshQueue }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(initial)
  const [preview, setPreview] = useState(null)
  const [leaves, setLeaves] = useState([])
  const [withdraw, setWithdraw] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    apiRequest(path).then(rows => { if (active) setLeaves(rows) })
      .catch(() => { if (active) setError('Could not load emergency leave. Refresh the dashboard to retry.') })
    return () => { active = false }
  }, [])

  function change(patch) {
    setDraft(prev => ({ ...prev, ...patch }))
    setPreview(null)
    setError('')
    setMessage('')
  }

  async function submit(action, id) {
    setBusy(true)
    setError('')
    setMessage('')
    const period = { date: draft.date, start: draft.full ? null : draft.start, end: draft.full ? null : draft.end }
    try {
      if (action === 'preview') {
        setPreview(await apiRequest(path + '/preview', { method: 'POST', body: period }))
        return
      }
      const rows = await apiRequest(id ? path + '/' + id + '/withdraw' : path, {
        method: 'POST', body: id ? undefined : { ...period, reason: draft.reason.trim(), expected: preview },
      })
      setLeaves(rows)
      setOpen(false)
      setWithdraw(null)
      change(initial())
      setMessage(id ? 'Leave withdrawn. Unchanged reservations were restored.' :
        'Emergency leave confirmed. Affected appointments: ' + preview.length + '.')
      try { await refreshQueue() } catch { setError('Leave saved. Refresh to update the queue.') }
    } catch (err) {
      setError(err.message)
      setPreview(null)
    } finally { setBusy(false) }
  }

  return <section className={panel + ' mt-5 space-y-4 text-slate-800'}>
    <div className="flex flex-wrap items-center gap-3">
      <button className={danger} aria-expanded={open} disabled={busy}
        onClick={() => { setOpen(!open); setWithdraw(null); change(initial()) }}>
        <TriangleAlert size={17}/> Emergency Leave
      </button>
      <span className="text-sm text-slate-600">Block bookings and notify affected patients in MADEASI.</span>
    </div>
    {open && <form onSubmit={e => { e.preventDefault(); submit('preview') }}>
      <fieldset className="min-w-0 space-y-4" disabled={busy}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label>Leave date<input className={control} type="date" required min={todayIST()} value={draft.date}
            onChange={e => change({ date: e.target.value })}/></label>
          <label>Leave duration<select className={control} value={draft.full ? 'full' : 'partial'}
            onChange={e => change({ full: e.target.value === 'full' })}>
            <option value="full">Full day</option><option value="partial">Partial day</option>
          </select></label>
          {!draft.full && ['start','end'].map(key => <label key={key}>{key === 'start' ? 'Start' : 'End'} (IST)
            <input className={control} type="time" required value={draft[key]} onChange={e => change({ [key]: e.target.value })}/>
          </label>)}
        </div>
        <label className="block">Private reason (optional)
          <textarea className={control} maxLength={500} rows="2" value={draft.reason}
            placeholder="Never shared with patients" onChange={e => change({ reason: e.target.value })}/>
        </label>
        <button className={secondary}>Preview affected appointments</button>
        {preview && <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <h3 className="font-bold">{period({ ...draft, start: draft.full ? null : draft.start })} · {preview.length} affected</h3>
          <ul className="max-h-48 overflow-auto">{preview.map(v =>
            <li key={v.id}>Token #{v.token} · {v.time?.slice(0,5) || 'Walk-in'} · {v.status}</li>)}</ul>
          <p>Patients will receive an in-app notice. Their reservations remain held until they reschedule, cancel or you withdraw leave.</p>
          <button type="button" className={danger} onClick={() => submit('confirm')}>Confirm emergency leave</button>
        </div>}
      </fieldset>
    </form>}
    {leaves.map(l => <div key={l.id} className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3">
      <strong>{period(l)}</strong>
      {withdraw === l.id ? <>
        <span>Restore only reservations that have not moved or been cancelled?</span>
        <button disabled={busy} className={danger} onClick={() => submit('withdraw',l.id)}>Confirm withdrawal</button>
        <button disabled={busy} className={secondary} onClick={() => setWithdraw(null)}>Keep leave</button>
      </> : <button disabled={busy} className={secondary} onClick={() => { setWithdraw(l.id); setOpen(false); change(initial()) }}>Withdraw leave</button>}
    </div>)}
    {busy && <p role="status">Updating emergency leave…</p>}
    {message && <p role="status" className="font-semibold text-teal-800">{message}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </section>
}
