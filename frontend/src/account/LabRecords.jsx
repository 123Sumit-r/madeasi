import { useState } from 'react'
import { Details, Filters, TestInfo } from './LabShared'
import { download, title, useLab } from './useLab'
import { groups, groupFor, matchesLab, stamp } from './lab'
import { panel, primary, secondary } from './doctor'

function Version({report,query}) {
  const [open,setOpen]=useState(false)
  const [failure,setFailure]=useState('')
  const {data,error}=useLab(open?'/reports/'+report.id+'?'+query:null)
  function save(print) {
    setFailure('')
    download(report.id,query,null,print).catch(e=>setFailure(e.message))
  }
  return <div className="space-y-2 border-t border-slate-200 pt-3 text-xs">
    <p className="font-semibold text-teal-800">Verified · Version {report.version} · Released {stamp(report.released_at)}</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Close Report':'View Report'}</button>
      <button type="button" className={secondary} onClick={()=>save(false)}>Download PDF</button>
      <button type="button" className={secondary} onClick={()=>save(true)}>Print Report</button>
    </div>
    {(failure || error) && <p role="alert">{failure || error}</p>}
    {open && (data?<Details report={data} query={query}/>:!error && <p role="status">Loading report…</p>)}
  </div>
}

export function LabRecords({link,visit,followUps=[],book}) {
  const query=link?'link='+link:visit?'visit='+visit:''
  const {data,error,refresh}=useLab('/records?'+query)
  const [filters,set]=useState({})
  if (error) return <p role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>
  if (!data) return <p role="status">Loading laboratory records…</p>
  const visible=data.filter(t=>matchesLab(t,filters))
  return <div className="min-w-0 space-y-5 wrap-anywhere">
    <h3 className={title}>{visit?'Review Laboratory Reports':'Lab Reports'}</h3>
    {!!data.length && <details className="space-y-3"><summary className="cursor-pointer text-sm font-bold text-teal-800">Search and filter lab records {Object.values(filters).some(Boolean) && "· Filters active"}</summary><Filters tests={data} filters={filters} set={set}/></details>}
    {groups.map((name,index)=>{
      const tests=visible.filter(t=>groupFor(t)===index)
      return <section key={name} className="space-y-3">
        <h4 className="font-bold text-[#123B70]">{name} ({tests.length})</h4>
        {!tests.length && <p className="text-sm text-slate-500">No {name.toLowerCase()} {Object.values(filters).some(Boolean)?'match your filters.':'yet.'}</p>}
        {tests.map(t=>{
          const fu=followUps.find(f=>f.original_appointment_id===t.appointment_id && f.follow_up_type==='REPORT_BASED')
          return <article key={t.id} className={panel+' space-y-3'}>
            <TestInfo test={t}/>
            {t.reports.map(report=><Version key={report.id} report={report} query={query}/>)}
            {fu?.status==='WAITING_FOR_REPORT' && visible.find(x=>x.appointment_id===t.appointment_id)===t && <p className="text-xs font-bold text-amber-800">Follow-up waiting · {fu.available_count} of {fu.required_count} required reports available</p>}
            {book && tests.find(x=>x.appointment_id===t.appointment_id)===t &&
              !visible.some(x=>x.appointment_id===t.appointment_id && groupFor(x)>index) && ['RECOMMENDED','OVERDUE'].includes(fu?.status) && <button type="button" className={primary} onClick={()=>book(fu)}>Book Follow-up</button>}
          </article>
        })}
      </section>
    })}
  </div>
}
