import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Building2, MapPin, Search } from 'lucide-react'
import { locationOptions } from './discovery'
import { panel, primary } from './doctor'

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

export default function HospitalFinder({ hospitals, failed }) {
  const navigate = useNavigate()
  const {state} = useLocation()
  const [query, setQuery] = useState(state?.finder || { location:'', q:'' })
  function search(event, byName) {
    event.preventDefault()
    const filters = { location:query.location.trim(), q:byName ? query.q.trim() : '' }
    navigate('/dashboard/patient', {replace:true,state:{finder:query}})
    navigate('/search', {state:{search:{tab:'hospitals',filters,page:0}}})
  }
  function clear() {
    setQuery({location:'',q:''})
    navigate('/dashboard/patient', {replace:true})
  }
  return <section className={panel + ' mt-5 text-[#123B70]'} aria-label="Find a hospital">
    <div className="grid gap-5 md:grid-cols-2">
      {['location','q'].map(name => {
        const byName = name === 'q'
        const Icon = byName ? Building2 : MapPin
        const title = byName ? 'Find Hospital by Name' : 'Find Hospital by Location'
        return <form key={name} className="min-w-0" onSubmit={e=>search(e, byName)}>
          <label htmlFor={'finder-'+name} className="mb-2 flex items-center gap-2 text-base font-bold">
            <Icon size={19} className="text-teal-700"/>{title}
          </label>
          <div className="flex gap-2">
            <input type="search" id={'finder-'+name} value={query[name]} maxLength={byName?200:150}
              list={byName?'hospital-names':'hospital-locations'} autoComplete="off"
              placeholder={byName?'Full or partial hospital name':'City, locality, sector or PIN'}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-3 text-sm focus:border-teal-700"
              onChange={e=>setQuery({...query,[name]:e.target.value})}/>
            <button aria-label={title} className={primary + ' flex items-center gap-2'}>
              <Search size={18}/><span className="hidden lg:inline">Search</span>
            </button>
          </div>
        </form>
      })}
    </div>
    <HospitalSuggestions hospitals={hospitals}/>
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
      <p className="mr-auto text-slate-600">{failed ? 'Suggestions unavailable. You can still search.' :
        'Enter a location to narrow your hospital name search.'}</p>
      <button className="font-bold text-teal-800 hover:underline" onClick={clear}>Clear Search</button>
      <Link to="/search" className="font-bold text-[#123B70] hover:underline">Browse doctors →</Link>
    </div>
  </section>
}
