import { useState } from 'react'
import { control, secondary } from './doctor'
import { label, stamp } from './lab'

import { download, grid } from './useLab'
export function Field({name,caption,value,...props}) {
  return <label className="block min-w-0 text-xs font-semibold text-slate-700">{caption}
    <input className={control} name={name} defaultValue={value ?? ''} {...props}/>
  </label>
}

export function Filters({tests,filters,set,staff=false}) {
  const bind = key => ({value:filters[key] || '',onChange:e=>set({...filters,[key]:e.target.value})})
  const keys=staff ? ['category','status','priority','doctor','availability'] : ['hospital','category','status']
  return <div className={grid+' rounded-2xl bg-slate-50 p-4 text-xs font-semibold'}>
    <label>Search<input type="search" className={control} placeholder={staff?'Patient, ID, visit or test':'Test, doctor or request ID'} {...bind('search')}/></label>
    <label>Ordered from<input type="date" className={control} {...bind('from')}/></label>
    <label>Through<input type="date" className={control} {...bind('to')}/></label>
    {keys.map(k=><label key={k}>{label(k)}<select className={control} {...bind(k)}>
      <option value="">All</option>
      {(k==='availability'?['Pending','Released','Delayed']:[...new Set(tests.map(t=>t[k]))]).map(o=><option key={o} value={o}>{o.replaceAll('_',' ')}</option>)}
    </select></label>)}
    <button type="button" className={secondary+' self-end'} onClick={()=>set({})}>Reset filters</button>
  </div>
}

export function TestInfo({test:t}) {
  return <div className="space-y-1.5 text-sm text-slate-600">
    <div className="flex flex-wrap items-center gap-2">
      <strong className="text-base text-[#123B70]">{t.name}</strong>
      <span className={'rounded-full px-3 py-1 text-xs font-bold '+(t.status==='CANCELLED'?'bg-slate-100 text-slate-600':'bg-teal-50 text-teal-800')}>{label(t.status)}</span>
      {t.delayed && <strong className="text-red-700">Delayed</strong>}
    </div>
    <p>{t.hospital} · {t.doctor} · {t.code} · {stamp(t.ordered_at)}</p>
    <p>{t.lab} · {t.location} · {t.hours} · {t.contact}</p>
    {t.preparation && <p>Preparation • {t.preparation}</p>}
    {t.instructions && <p>Instructions • {t.instructions}</p>}
    {t.registered_at && <p>Registered {stamp(t.registered_at)} · {t.sample?'Sample collected '+stamp(t.collected_at):'Procedure '+stamp(t.started_at)}</p>}
    {!['CANCELLED','REPORT_AVAILABLE'].includes(t.status) && <p className="font-semibold text-teal-800">{t.revised?'Revised estimate':'Estimated availability'} · {stamp(t.expected_at)}</p>}
  </div>
}

export function Details({report:r,query=''}) {
  const [error,setError]=useState('')
  return <div className="space-y-2 rounded-xl border border-teal-100 bg-teal-50/40 p-4 text-sm wrap-anywhere">
    <strong>{r.name} · Version {r.version} · {label(r.state)}</strong>
    <p>{r.patient} · {r.health_id} · {r.code}</p>
    <p>{r.hospital} · {r.lab} · {r.sample?'Sample':'Procedure'} {stamp(r.collected_at || r.started_at)}</p>
    <p>Prepared by {r.prepared_by} · Completed {stamp(r.completed_at)}</p>
    {r.verified_at && <p>Verified by {r.verified_by} · {stamp(r.verified_at)} · Released {stamp(r.released_at)}</p>}
    {!!r.observations.length && <table className="w-full table-fixed text-left text-xs"><thead><tr>
      {['Parameter','Value','Unit','Reference'].map(h=><th className="py-2" key={h}>{h}</th>)}
    </tr></thead><tbody>{r.observations.map((o,i)=><tr key={i} className="border-t border-teal-100">
      {[o.parameter,o.value,o.unit,o.reference].map((v,k)=><td className="py-2 pr-1" key={k}>{v || '—'}</td>)}
    </tr>)}</tbody></table>}
    {r.remarks && <p className="whitespace-pre-wrap">{r.remarks}</p>}
    {r.correction && <p className="font-bold text-amber-900">Correction requested · {r.correction}</p>}
    {r.files.map((file,i)=><button type="button" className={secondary} key={file.id} onClick={()=>download(r.report_id,query,file).catch(e=>setError(e.message))}>Download attachment {i+1} ({file.mime})</button>)}
    {error && <p role="alert">{error}</p>}
  </div>
}
