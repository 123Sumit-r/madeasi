import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { dashboard, onRefresh } from '../services/live'
import { apiRequest } from '../services/apiClient'
import { control, panel, primary, secondary, shift, todayIST, visitNames } from './doctor'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const base = { start: '09:00', end: '17:00', minutes: 30, breaks: [] }
const colors = {
  Available: 'bg-teal-50 text-teal-800', Booked: 'bg-blue-100 text-blue-900',
  Blocked: 'bg-amber-100 text-amber-900', Unavailable: 'bg-slate-100 text-slate-600',
}
const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay() || 7
const toggle = (list, value) => list.includes(value) ? list.filter(x => x !== value) : [...list, value]

function Hours({ hours, change }) {
  function time(label, value, update) {
    return <label>{label}<input type="time" className={control} required value={value.slice(0, 5)}
      onChange={e => update(e.target.value)}/></label>
  }
  const breaks = hours.breaks
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {time('Start', hours.start, start => change({ ...hours, start }))}
      {time('End', hours.end, end => change({ ...hours, end }))}
      <label className="col-span-2 sm:col-span-1">Visit length (minutes)
        <input type="number" required min="5" max="240" value={hours.minutes} className={control}
          onChange={e => change({ ...hours, minutes: e.target.value })}/></label>
    </div>
    {breaks.map((pause, i) => {
      const update = patch => change({ ...hours, breaks: breaks.map((b, j) => i === j ? { ...b, ...patch } : b) })
      return <div key={i} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
        {time('Break start', pause.start, start => update({ start }))}
        {time('Break end', pause.end, end => update({ end }))}
        <button type="button" className="col-span-2 py-2 text-red-700 sm:col-span-1"
          onClick={() => change({ ...hours, breaks: breaks.filter((_, j) => i !== j) })}>Remove break</button>
      </div>
    })}
    <button type="button" className={secondary} disabled={breaks.length >= 16}
      onClick={() => change({ ...hours, breaks: [...breaks, { start: '13:00', end: '14:00' }] })}>Add break</button>
    <p className="text-xs font-normal text-slate-600">Any visit that overlaps lunch or another break is blocked.</p>
  </div>
}

function ScheduleEditor({ schedule, start, cancel, saved }) {
  const [draft, setDraft] = useState(schedule)
  const [day, setDay] = useState(weekday(start))
  const [date, setDate] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const hoursFor = n => draft.week.find(w => w.day === n)?.hours
  const hours = hoursFor(day)
  const exception = draft.dates.find(d => d.date === date)
  function changeDay(n, hours) {
    const week = draft.week.filter(w => w.day !== n)
    if (hours) week.push({ day: n, hours })
    setDraft({ ...draft, week })
    setDay(n)
  }
  function changeDate(kind, custom = hoursFor(weekday(date)) || base) {
    const dates = draft.dates.filter(d => d.date !== date)
    if (kind) dates.push({ date, kind, hours: kind === 'CUSTOM' ? custom : null })
    setDraft({ ...draft, dates })
  }
  async function submit(e) {
    e.preventDefault()
    if (!draft.types.length) return setError('Choose at least one visit type.')
    if (draft.week.some(w => !w.hours.start || !w.hours.end || !w.hours.minutes))
      return setError('Complete the start, end and duration for every working day.')
    setBusy(true)
    setError('')
    try {
      const next = await apiRequest('/v1/doctors/me/schedule', { method: 'PUT', body: draft })
      saved(next.types)
    } catch (err) {
      setError(err.validationErrors ? 'Check every day and override. Visits must be 5–240 minutes.' : err.message)
    } finally { setBusy(false) }
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy} className="min-w-0 space-y-5 font-semibold">
      <div>
        <h3>Visit types</h3>
        <div className="mt-2 flex flex-wrap gap-3">{Object.entries(visitNames).map(([key, label]) =>
          <label key={key}><input type="checkbox" className="accent-teal-700" checked={draft.types.includes(key)}
            onChange={() => setDraft({ ...draft, types: toggle(draft.types, key) })}/> {label}</label>)}</div>
      </div>
      <div className="space-y-3 rounded-2xl bg-slate-50 p-3">
        <h3>Weekly hours</h3>
        <div className="flex flex-wrap gap-2">{days.map((name, i) =>
          <button key={name} type="button" aria-pressed={day === i + 1} onClick={() => setDay(i + 1)}
            className={day === i + 1 ? primary : secondary}>{name} {hoursFor(i + 1) ? '' : '· Off'}</button>)}</div>
        <label className="block"><input type="checkbox" checked={!!hours} className="accent-teal-700"
          onChange={() => changeDay(day, hours ? null : base)}/> Working day · {days[day - 1]}</label>
        {hours && <>
          <Hours hours={hours} change={next => changeDay(day, next)}/>
          <button type="button" className="text-teal-700 underline"
            onClick={() => setDraft({ ...draft, week: draft.week.map(w => ({ ...w, hours })) })}>
            Copy these hours and breaks to all working days
          </button>
        </>}
      </div>
      <div className="space-y-3 rounded-2xl bg-slate-50 p-3">
        <h3>Holidays, leave and custom dates</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Override date<input type="date" required className={control} value={date} onChange={e => setDate(e.target.value)}/></label>
          <label>Availability<select className={control} disabled={!date} value={exception?.kind || ''} onChange={e => changeDate(e.target.value)}>
            <option value="">Use weekly hours</option><option value="HOLIDAY">Holiday</option>
            <option value="LEAVE">Leave</option><option value="CUSTOM">Custom hours</option>
          </select></label>
        </div>
        {exception?.hours && <Hours hours={exception.hours} change={next => changeDate('CUSTOM', next)}/>}
        <div className="flex flex-wrap gap-2">
          {draft.dates.map(d => <button type="button" key={d.date} className={secondary}
            onClick={() => setDate(d.date)}>{d.date} · {d.kind}</button>)}
        </div>
        <p className="text-xs font-normal text-slate-600">Select a saved date and choose “Use weekly hours” to clear its override.</p>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primary}>{busy ? 'Saving…' : 'Save schedule'}</button>
        <button type="button" className={secondary} onClick={cancel}>Cancel</button>
      </div>
    </fieldset>
  </form>
}

export default function DoctorCalendar({ onSaved }) {
  const [date, setDate] = useState(todayIST)
  const [count, setCount] = useState(1)
  const [result, setResult] = useState(null)
  const [editing, setEditing] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [success, setSuccess] = useState(false)
  const start = count === 1 ? date : shift(date, 1 - weekday(date))
  const request = [start, count, refresh].join('/')
  const { data, error } = result?.request === request ? result : {}
  useEffect(() => {
    let active = true
    if (editing) return
    let seq = 0
    function load() {
      const read = ++seq
      apiRequest('/v1/doctors/me/calendar?start=' + start + '&days=' + count)
        .then(data => { if (active && read === seq) setResult({ request, data }) })
        .catch(e => { if (active && read === seq) setResult({ request, error: e.message }) })
    }
    load()
    const stop = onRefresh(dashboard, load)
    return () => { active = false; stop() }
  }, [start, count, request, editing])

  function saved(types) {
    setEditing(false)
    setSuccess(true)
    onSaved(types)
    setRefresh(refresh + 1)
  }
  return <section className={panel + ' space-y-4'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-bold"><CalendarDays size={20}/> Availability · IST</h2>
      {data && !editing && <button className={primary} onClick={() => { setEditing(true); setSuccess(false) }}>Edit schedule</button>}
    </div>
    {success && <p role="status" className="text-teal-700">Schedule saved.</p>}
    {editing ? <ScheduleEditor schedule={data.schedule} start={date} cancel={() => setEditing(false)} saved={saved}/> : <>
      <div className="flex flex-wrap items-center gap-2">
        <button aria-label="Previous" className={secondary} onClick={() => setDate(shift(date, -count))}><ChevronLeft size={18}/></button>
        <input aria-label="Calendar date" type="date" className={secondary} value={date}
          onChange={e => { if (e.target.value) setDate(e.target.value) }}/>
        <button aria-label="Next" className={secondary} onClick={() => setDate(shift(date, count))}><ChevronRight size={18}/></button>
        {[1, 7].map(n => <button key={n} className={n === count ? primary : secondary}
          aria-pressed={n === count} onClick={() => setCount(n)}>{n === 1 ? 'Day' : 'Week'}</button>)}
        <button className={secondary} onClick={() => setRefresh(refresh + 1)}>Refresh</button>
      </div>
      {error ? <p role="alert" className="text-red-700">{error}</p> : !data ? <p role="status">Loading availability…</p> : <>
        {!data.accepting && <p>New bookings are paused for this doctor.</p>}
        <div className="flex flex-wrap gap-2">{Object.entries(colors).map(([name, color]) =>
          <span key={name} className={'rounded-lg px-2 py-1 text-xs font-semibold ' + color}>{name}</span>)}</div>
        <div className={count === 7 ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-7' : ''}>
          {data.days.map(d => <div key={d.date} className="min-w-0 rounded-xl border border-slate-200 p-2">
            <h3 className="mb-2 font-bold">{days[weekday(d.date) - 1]} {d.date.slice(5)} <span className={d.label === 'LEAVE'
              ? 'block text-xs text-red-700' : 'block text-xs capitalize text-slate-500'}>
              {d.label === 'LEAVE' ? 'On Leave' : d.label.toLowerCase()}</span></h3>
            <div className="flex flex-wrap gap-1.5">{d.slots.length ? d.slots.map(s =>
              <span key={s.time} className={'flex flex-col rounded-lg px-2 py-1 text-center text-xs ' + colors[s.status]}>
                <strong>{s.time.slice(0, 5)}</strong>{s.status}</span>) : <p className="text-xs text-slate-600">Unavailable</p>}</div>
          </div>)}
        </div>
      </>}
    </>}
  </section>
}
