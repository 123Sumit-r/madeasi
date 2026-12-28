import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Building2, MapPin, Search } from 'lucide-react'
import { locationOptions } from './discovery'
import { hospitalFilters } from './patientDashboard'
import { useAutoRefresh } from './usePatientCalendar'

export function HospitalSuggestions({ hospitals }) {
  return <>
    <datalist id="hospital-locations">
      {locationOptions(hospitals).map(place => <option key={place} value={place}/>)}
    </datalist>
    <datalist id="hospital-names">
      {hospitals.map(h => <option key={h.id} value={h.name}>{h.address}, {h.city}</option>)}
    </datalist>
  </>
}

export default function HospitalFinder() {
  const navigate = useNavigate()
  const {state} = useLocation()
  const [query, setQuery] = useState(state?.finder?.q || state?.finder?.location || '')
  const {value,error,refresh}=useAutoRefresh('/v1/search/options')
  const hospitals=value?.hospitals || []
  const cities=[...new Set(hospitals.map(h=>h.city).filter(Boolean))].sort().slice(0,5)
  function search(filters) {
    navigate('/dashboard/patient', {replace:true,state:{finder:filters}})
    navigate('/search', {state:{search:{tab:'hospitals',filters,page:0}}})
  }
  return <section className="mt-4 rounded-2xl border border-teal-200 bg-white p-4 text-[#123B70] shadow-sm sm:px-6 sm:py-5" aria-labelledby="finder-title">
    <div className="flex items-start gap-3">
      <span className="hidden rounded-xl bg-teal-50 p-3 text-teal-800 sm:inline-flex"><Building2 size={24}/></span>
      <div>
        <h2 id="finder-title" className="text-xl font-extrabold sm:text-2xl">Find Doctors &amp; Hospitals</h2>
        <p className="mt-1 text-sm text-slate-600">Find a hospital, choose your doctor and book your appointment.</p>
      </div>
    </div>
    <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={event=>{
      event.preventDefault()
      search(hospitalFilters(query,hospitals))
    }}>
      <label className="relative min-w-0 flex-1">
        <MapPin className="absolute top-3.5 left-3 text-teal-700" size={20}/>
        <input type="search" aria-label="City or hospital name" value={query} maxLength={200}
          list="hospital-finder-options" autoComplete="off" placeholder="Enter city or hospital name"
          className="min-h-12 w-full rounded-xl border border-slate-300 pr-2 pl-10 text-base placeholder:text-slate-500 focus:outline-2 focus:outline-teal-700"
          onChange={event=>setQuery(event.target.value)}/>
      </label>
      <datalist id="hospital-finder-options">
        {locationOptions(hospitals).map(place=><option key={place} value={place}/>)}
        {hospitals.map(h=><option key={h.id} value={h.name}>{h.locality} {h.city}</option>)}
      </datalist>
      <button className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-9 font-bold text-white hover:bg-teal-800">
        <Search size={19}/> Search
      </button>
    </form>
    <div className="mt-2 flex flex-wrap items-center gap-x-2 text-sm">
      {error ? <p role="status">Suggestions unavailable. <button className="min-h-11 font-bold underline" onClick={refresh}>Retry</button></p>
        : !value ? <p role="status">Loading locations…</p>
        : !hospitals.length ? <p role="status">No hospitals available right now.</p> :
          cities.length>0 && <>
            <span className="font-medium text-slate-600">Available locations</span>
            {cities.map(city=><button key={city} className="min-h-11 max-w-full font-bold text-teal-800" onClick={()=>search({location:city})}>
              <span className="block rounded-full bg-teal-50 px-3 py-1.5 wrap-anywhere hover:bg-teal-100">{city}</span>
            </button>)}
          </>}
      <Link to="/search" className="ml-auto inline-flex min-h-11 items-center font-bold hover:underline">Browse all doctors →</Link>
    </div>
  </section>
}
