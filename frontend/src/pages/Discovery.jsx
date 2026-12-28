import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Building2, CalendarDays, MapPin, Search, Stethoscope } from 'lucide-react'
import { apiRequest } from '../services/apiClient'
import { HospitalSuggestions } from '../account/HospitalFinder'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { Portrait } from '../account/DoctorProfile'
import { TodayStatus } from '../account/PatientAvailability'
import { useAutoRefresh } from '../account/usePatientCalendar'
import { bookingTarget, searchPath, consultationLabel, filterChoices } from '../account/discovery'
import { control, panel, primary, secondary } from '../account/doctor'

const types = { GOVERNMENT:'Government', PRIVATE:'Private', MULTI_SPECIALTY:'Multi-specialty',
  CLINIC:'Clinic', DIAGNOSTIC_CENTER:'Diagnostic center' }
const action = ' inline-flex items-center justify-center text-center text-sm'
const label = 'block min-w-0 text-sm font-semibold text-slate-600'
const tidy = items => items.length ? items.join(', ') : 'Not listed'
const dateLabel = value => new Date(value.slice(0,10) + 'T00:00:00Z').toLocaleDateString('en-GB',
  { timeZone:'UTC', day:'numeric', month:'short', year:'numeric' }) + ' · ' + value.slice(11,16)

function Doctor({ doctor: d, filters }) {
  return <article className={panel + ' flex min-w-0 flex-col gap-4 wrap-anywhere'}>
    <div className="flex items-center gap-4">
      <Portrait profile={{fullName:d.fullName,details:{photo:d.photo}}}/>
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-[#123B70]">{d.fullName}</h2>
        <p className="font-semibold text-teal-700">{d.specialization}</p>
        <p className="text-slate-600">{d.qualification} · {d.experienceYears} years</p>
        {d.rating != null && <p className="text-amber-800">★ {d.rating} / 5</p>}
      </div>
    </div>
    <div className="space-y-1 text-slate-600">
      <p className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0"/>{d.hospital}{!d.demo && ' · ' + d.city}</p>
      {d.conditions && <p><strong>Conditions treated</strong> · {d.conditions}</p>}
      <p>Languages · {d.languages || 'Not listed'}</p>
      <p>{d.types.map(key => consultationLabel(key)).join(' · ')}</p>
      <p className="font-bold text-[#123B70]">₹{d.consultationFee} consultation</p>
    </div>
    <div className="mt-auto space-y-2 rounded-xl bg-slate-50 p-3">
      <TodayStatus status={d.status} emergency={d.emergency}/>
      <p className="text-xs text-slate-600">Today's hours · {d.start ? d.start.slice(0,5) + '–' + d.end.slice(0,5) + ' IST' : 'Closed'}</p>
      <p className="flex items-center gap-2 font-semibold text-[#123B70]"><CalendarDays size={16} className="shrink-0"/>
        {d.next ? 'Next · ' + dateLabel(d.next) + ' IST' : 'No upcoming slots'}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <Link className={secondary + action + ' grow'} to={`/search/hospitals/${d.hospitalId}/doctors/${d.id}`} state={bookingTarget(d,filters,false)}>View Profile</Link>
      {d.next ? <Link className={primary + action + ' grow'} to={`/search/hospitals/${d.hospitalId}/doctors/${d.id}`} state={bookingTarget(d,filters,true)}>Book Appointment</Link>
        : <button disabled className={primary + action + ' grow'}>Book Appointment</button>}
    </div>
  </article>
}

function Hospital({ hospital: h, details=false }) {
  return <article className={panel + ' min-w-0 gap-4 wrap-anywhere text-slate-600 ' +
    (details ? 'grid sm:grid-cols-2' : 'flex flex-col')}>
    <div className="flex items-center gap-3">
      <span className="rounded-2xl bg-teal-50 p-4 text-teal-700"><Building2 size={30}/></span>
      <div><h2 className="text-lg font-bold text-[#123B70]">{h.name}</h2>
        <p>{types[h.type]}{h.verified && ' · Verified hospital'}</p></div>
    </div>
    <div className="space-y-2">
      <p className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0"/>{h.address}, {h.city}{h.city !== h.state && ', ' + h.state} {h.pincode}</p>
      <p>{h.phone} · {h.email || 'Email not listed'}</p>
      {h.openingHours && <p>Opening hours · {h.openingHours}</p>}
      {details && <><p>{h.description}</p><p>{h.website}</p></>}
    </div>
    <dl className="space-y-1">
      <dt className="font-bold text-[#123B70]">Departments</dt><dd>{tidy(h.departments)}</dd>
      {!!h.facilities.length && <><dt className="pt-2 font-bold text-[#123B70]">Facilities</dt><dd>{tidy(h.facilities)}</dd></>}
      <dd className="pt-1 font-bold text-teal-700">{h.doctorCount} registered {h.doctorCount === 1 ? 'doctor' : 'doctors'}</dd>
      {!h.doctorCount && <dd className="mt-2 text-sm">No active doctors yet. Appointment booking is unavailable.</dd>}
    </dl>
    {details && <div className="rounded-xl bg-slate-50 p-3">
      <h3 className="font-bold text-[#123B70]">Specializations</h3><p>{tidy(h.specializations)}</p>
      <p className="mt-2">{h.demo ? 'Demo hospital · No real medical services or contact details.' : h.verified ? 'Verified hospital' : 'Verification pending'}</p>
    </div>}
    {!details && <div className="mt-auto flex flex-wrap gap-2">
      <Link className={secondary + ' grow text-center'} to={'/search/hospitals/'+h.id} state={{fromResults:true}}>View Hospital</Link>
      {h.doctorCount ? <Link className={primary + ' grow text-center'} to={'/search/hospitals/'+h.id+'#doctors'} state={{fromResults:true}}>Find Doctors</Link>
        : <button disabled className={primary + ' grow opacity-50'}>Book Appointment</button>}
    </div>}
  </article>
}

const initial = tab => ({ tab, page:0, filters:{} })

function Filters({ state, options, apply, clear }) {
  const { tab, filters, hospitalName } = state
  const [draft, setDraft] = useState(filters)
  const doctors = tab === 'doctors'
  const placeholder = doctors ? 'Search by doctor name or specialization' : 'Search by hospital name'
  const field = name => ({
    name, value: draft[name] || '',
    onChange: e => setDraft({ ...draft, [name]: e.target.value }),
  })
  const choices = filterChoices(options, doctors)
  return <form className={panel + ' space-y-4'} onSubmit={e => { e.preventDefault(); apply(draft) }}>
    {!doctors && <HospitalSuggestions hospitals={options?.hospitals || []}/>}
    {hospitalName && <p className="font-semibold text-teal-800">Doctors at {hospitalName}</p>}
    <div className="flex flex-col gap-2 sm:flex-row">
      <label className="relative min-w-0 flex-1">
        <Search size={18} className="absolute left-3 top-3.5 text-slate-500"/>
        <input {...field('q')} type="search" list={doctors ? undefined : 'hospital-names'} aria-label={placeholder} placeholder={placeholder}
          maxLength={doctors ? 150 : 200} className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-2 text-sm focus:border-teal-600 max-sm:text-xs"/>
      </label>
      <button className={primary + ' min-h-11 sm:px-10'}>Search</button>
    </div>
    <div className={'grid items-end gap-3 sm:grid-cols-2 ' + (doctors ? 'lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]' : 'lg:grid-cols-[1fr_1fr_auto]')}>
      {choices.map(({name,title,all,values}) => <label key={name} className={label}>
        {title}
        {name === 'location' ? <input {...field(name)} className={control} type="search" list="hospital-locations"
          autoComplete="off" placeholder="City, locality, sector or PIN" maxLength={150}/> :
        <select {...field(name)} aria-label={title} className={control}>
          <option value="">{all}</option>
          {values.map(v => <option key={v} value={v}>{name === 'type' ? types[v] : name === 'visit' ? consultationLabel(v)
            : name === 'availability' ? (v === 'today' ? 'Available Today' : 'Available Tomorrow') : v}</option>)}
        </select>}
      </label>)}
      <button type="button" className={secondary + ' min-h-11'} onClick={clear}>Clear Filters</button>
    </div>
  </form>
}

export default function Discovery() {
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state?.search || initial('doctors')
  const { tab, page, filters } = state
  const doctors = tab === 'doctors'
  const [options, setOptions] = useState()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => apiRequest('/v1/search/options')
      .then(value => { if (active) setOptions(value) })
      .catch(() => { if (active) setOptions(null) }), 0)
    return () => { active = false; clearTimeout(timer) }
  }, [retry])
  const { value:results, error, refresh } = useAutoRefresh(searchPath(tab,filters,page))
  function change(next, replace=true) {
    navigate('/search', { replace, state:{ search:next } })
    window.scrollTo(0,0)
  }
  const clear = () => change(initial(tab))
  const filtered = Object.values(filters).some(Boolean)
  return <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
    <Navbar/>
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
      <Link className="text-sm font-semibold text-teal-700" to="/dashboard/patient" state={{finder:{location:filters.location || '',q:doctors ? '' : filters.q || ''}}}>← Patient dashboard</Link>
      <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">Find Doctors &amp; Hospitals</h1>
      <div className="my-5 flex gap-2">
        {['doctors','hospitals'].map(t => <button key={t} aria-pressed={tab===t}
          className={(tab===t ? primary : secondary) + action + ' gap-2'} onClick={() => { if (tab!==t) change(initial(t)) }}>
          {t==='doctors' ? <><Stethoscope size={17}/>Doctors</> : <><Building2 size={17}/>Hospitals</>}
        </button>)}
      </div>
      <Filters key={location.key} state={state} options={options}
        apply={fields => change({...state, filters:fields, page:0})} clear={clear}/>
      {!doctors && !!filters.q!==!!filters.location && (filters.q || filters.location).length<=150 &&
        <button className="min-h-11 max-w-full wrap-anywhere text-sm font-bold text-teal-800 hover:underline" onClick={()=>{
          const {q,location,...rest}=filters
          change({...state,filters:{...rest,...(q?{location:q}:{q:location})},page:0})
        }}>Search “{filters.q || filters.location}” as a {filters.q?'location':'hospital name'} instead</button>}
      {options === null && <p role="alert" className="mt-3 text-red-800">Filters unavailable. <button className="underline" onClick={()=>setRetry(retry+1)}>Retry</button></p>}
      <section aria-label="Search results" className="mt-6 min-w-0 space-y-4">
        <p role="status" className="font-bold">{error ? 'Search failed' : results ?
          results.totalElements + (results.totalElements===1 ? ' result' : ' results') : 'Searching…'}</p>
        {error && <p role="alert" className={panel + ' text-red-800'}>{error} <button className="underline" onClick={refresh}>Try again</button></p>}
        {results && <>
          {!results.content.length && <div className={panel + ' text-center'}>
            {doctors ? <Stethoscope className="mx-auto text-teal-700" size={32}/> : <Building2 className="mx-auto text-teal-700" size={32}/>}
            <h2 className="mt-3 text-lg font-bold">{filtered ? 'No matching ' + tab : 'No ' + tab + ' listed yet'}</h2>
            <p className="mt-1 text-slate-600">{filtered ? 'Try another name or clear your filters to see all listings.' :
              'New listings will appear here when they are available.'}</p>
            <button className={secondary + ' mt-4'} onClick={clear}>Clear Filters</button>
          </div>}
          <div className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
            {results.content.map(d => doctors ? <Doctor key={d.id} doctor={d} filters={filters}/> :
              <Hospital key={d.id} hospital={d}/>)}
          </div>
          {(page>0 || results.totalPages>1) && <nav aria-label="Results pages" className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <button className={secondary} disabled={!page} onClick={() => change({...state,page:page-1})}>Previous</button>
            Page {page+1} of {results.totalPages}
            <button className={secondary} disabled={results.last} onClick={() => change({...state,page:page+1})}>Next</button>
          </nav>}
        </>}
      </section>
    </main>
    <Footer/>
  </div>
}

export function HospitalDetails() {
  const { hospitalId } = useParams()
  const { state, hash } = useLocation()
  const navigate = useNavigate()
  const filters = state?.filters || {}
  const page = state?.page || 0
  const hospital = useAutoRefresh(searchPath('hospitals',{hospitalId},0))
  const h = hospital.value?.content[0]
  const staff = useAutoRefresh(h && searchPath('doctors',{ ...filters, hospitalId },page))
  function change(next, nextPage=0) {
    navigate('/search/hospitals/'+hospitalId+'#doctors', {replace:true,state:{...state, filters:next,page:nextPage}})
  }
  useEffect(() => {
    if (hash && h?.id) document.getElementById('doctors')?.scrollIntoView()
    else window.scrollTo(0,0)
  }, [hash,h?.id])
  const select = (name,title,values) => <label className={label}>{title}
    <select aria-label={title} className={control} value={filters[name] || ''} onChange={e=>change({...filters,[name]:e.target.value})}>
      <option value="">All</option>
      {values.map(v=><option key={v} value={v}>{name === 'availability' ? (v==='today'?'Available Today':'Available Tomorrow') : v}</option>)}
    </select>
  </label>
  return <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
    <Navbar/>
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-7 sm:px-6">
      {state?.fromResults ? <button className={secondary} onClick={()=>navigate(-1)}>← Back to hospital results</button>
        : <Link to="/search" className={secondary}>Find Doctors &amp; Hospitals</Link>}
      {hospital.error || staff.error ? <p role="alert">{hospital.error || staff.error} <button className={secondary}
        onClick={hospital.error ? hospital.refresh : staff.refresh}>Retry</button></p>
        : !hospital.value ? <p role="status">Loading hospital…</p> : !h ? <p>This hospital is no longer listed.</p> : <>
        <Hospital hospital={h} details/>
        <section id="doctors" className="scroll-mt-24 space-y-4">
          <h1 className="text-xl font-extrabold">Doctors at {h.name}</h1>
          <div className={panel + ' grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]'}>
            {select('department','Department',h.departments)}
            {select('specialization','Specialization',h.specializations)}
            {select('availability','Availability',['today','tomorrow'])}
            <button className={secondary + ' min-h-11'} onClick={()=>change({})}>Clear Filters</button>
          </div>
          {!staff.value ? <p role="status">Checking doctor availability…</p> :
            !staff.value.content.length ? <p>No doctors match this selection.</p> :
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {staff.value.content.map(d=><Doctor key={d.id} doctor={d} filters={filters}/>)}
            </div>}
          {(page>0 || staff.value?.totalPages>1) && <nav className="flex justify-between">
            <button className={secondary} disabled={!page} onClick={()=>change(filters,page-1)}>Previous</button>
            <button className={secondary} disabled={!staff.value || staff.value.last} onClick={()=>change(filters,page+1)}>Next</button>
          </nav>}
        </section>
      </>}
    </main>
    <Footer/>
  </div>
}
