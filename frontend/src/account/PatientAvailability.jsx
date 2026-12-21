import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { shift, todayIST } from './doctor'

const colors = {
  Available: 'bg-green-50 text-green-800 border-green-200',
  'On Leave': 'bg-red-50 text-red-800 border-red-200',
  'Fully Booked': 'bg-orange-50 text-orange-800 border-orange-200',
  Holiday: 'bg-slate-100 text-slate-600 border-slate-200',
  Unavailable: 'bg-slate-100 text-slate-600 border-slate-200',
}
const label = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
})

export function TodayStatus({ status, emergency }) {
  return <span className={'inline-flex rounded-full border px-2 py-1 text-xs font-bold ' + colors[status]}>
    Today · {status}{emergency && <strong className="ml-1 rounded bg-red-100 px-1 text-red-800">Emergency leave</strong>}
  </span>
}

export function DoctorResults({ doctors, choose, selected }) {
  return <div aria-label="Doctor results" className="max-h-56 space-y-2 overflow-y-auto">
    {doctors.length === 0 && <p className="text-sm text-slate-500">No doctors listed at this hospital.</p>}
    {doctors.map(d => <button key={d.id} type="button" aria-pressed={selected === String(d.id)}
      onClick={() => choose(String(d.id))}
      className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-left text-sm hover:border-teal-500 aria-pressed:border-teal-600 aria-pressed:bg-teal-50/40">
      <span className="min-w-0 wrap-anywhere"><strong className="block text-[#123B70]">{d.fullName}</strong>
        <span className="text-xs text-slate-600">{d.specialization}</span></span>
      <TodayStatus status={d.todayStatus} emergency={d.emergency}/>
    </button>)}
  </div>
}

export function PatientWeek({ calendar, date, choose }) {
  const [first] = calendar.days
  if (!first) return <p role="alert">This doctor is no longer listed at this hospital.</p>
  const selected = calendar.days.find(d => d.date === date)
  const next = calendar.next?.slice(0, 10)
  const arrow = 'rounded-lg border border-slate-200 p-2 hover:bg-slate-50 disabled:opacity-30'
  return <section aria-label="Appointment calendar" className="space-y-3 text-sm text-[#123B70]">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 font-bold"><CalendarDays size={18}/> Availability · IST</h3>
      <div className="flex gap-1">
        <button type="button" aria-label="Previous week" className={arrow} disabled={first.date <= todayIST()}
          onClick={() => choose(shift(first.date, -7))}><ChevronLeft size={16}/></button>
        <button type="button" className={arrow} onClick={() => choose(todayIST())}>Today</button>
        <button type="button" aria-label="Next week" className={arrow}
          onClick={() => choose(shift(first.date, 7))}><ChevronRight size={16}/></button>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
      {calendar.days.map(d => <button key={d.date} type="button" aria-pressed={date === d.date}
        onClick={() => choose(d.date)}
        className={'rounded-xl border px-1 py-2 text-xs hover:shadow-sm aria-pressed:ring-2 aria-pressed:ring-[#123B70] aria-pressed:ring-offset-1 ' + colors[d.status]}>
        <strong className="block">{label(d.date)}</strong>{d.status}
        {calendar.emergencies?.some(c => c.date === d.date) && <span className="block font-semibold text-red-800">Emergency leave</span>}
      </button>)}
    </div>
    {selected && <div className="flex flex-wrap items-center gap-2 font-semibold">
      <Clock3 size={16}/>{label(date)} · {selected.start ? 'Consultation hours ' + selected.start.slice(0,5) + '–' + selected.end.slice(0,5) : selected.status}
    </div>}
    {calendar.emergencies?.filter(c => c.date === date).map(c =>
      <p className="font-semibold text-red-800" key={c.start || 'full'}>Emergency leave · {c.start ? c.start.slice(0,5) + '–' + c.end.slice(0,5) + ' IST' : 'Full day'}</p>)}
    {next ? <button type="button" className="w-full rounded-xl bg-[#123B70] px-3 py-2.5 text-left text-white hover:bg-[#0f2e57]"
      onClick={() => choose(next)}>Next available · <strong>{label(next)} at {calendar.next.slice(11,16)}</strong> →</button>
      : <p className="text-slate-600">No upcoming appointments available.</p>}
  </section>
}
