import { useEffect, useState } from 'react'
import { CheckCircle2, MessageSquareText, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { apiRequest } from '../services/apiClient'
import { categories, dimensions, statuses } from './config'

const endpoint='/v1/beta/feedback'
const field='mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 focus:outline-teal-600'
const card='rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7'
const button='rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50'
const label=s=>s.replaceAll('_',' ')

export function Feedback(){
  const [ratings,setRatings]=useState({})
  const [busy,setBusy]=useState(false)
  const [done,setDone]=useState(false)
  const [error,setError]=useState('')
  async function submit(e){
    e.preventDefault()
    if(busy)return
    const form=new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await apiRequest(endpoint,{method:'POST',body:{...Object.fromEntries(form),...ratings}})
      setDone(true)
    }catch(err){
      setError(err.status===429?'Submission limit reached. Please wait before trying again.':
        err.status===409?'You already sent this feedback.':
        err.status===400?'Check the ratings and remove links, markup and contact information.':'Unable to submit feedback. Try again later.')
    }finally{setBusy(false)}
  }
  return <div className="min-h-screen bg-slate-50 text-[#123b70]"><Navbar/>
    <main className="mx-auto max-w-5xl px-4 py-9">
      {done ? <section className={card} role="status"><CheckCircle2 className="text-teal-700" size={36}/><h1 className="my-4 text-2xl font-bold">Feedback received</h1>
        <p>Thank you for testing MADEASI. The beta team will review your feedback.</p><Link className="mt-5 inline-block font-bold text-teal-700 underline" to="/dashboard">Back to dashboard</Link></section> :
      <><h1 className="flex items-center gap-3 text-3xl font-bold"><MessageSquareText className="text-teal-700"/>Give Feedback</h1>
        <p className="my-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">Only describe the website. Never include personal details, passwords, contact information or medical data. System administrators can review submissions for 30 days.</p>
        <form onSubmit={submit} className="grid gap-5 lg:grid-cols-2">
          <section className={card}><h2 className="text-lg font-bold">Rate your experience</h2><p className="mt-1 text-sm text-slate-600">Choose a rating for each area. 1 is poor and 5 is excellent.</p>
            {Object.entries(dimensions).map(([key,title])=><fieldset key={key} className="mt-5">
              <legend className="text-sm font-semibold">{title}</legend>
              <div className="mt-1 flex gap-1">{[1,2,3,4,5].map(n=><label key={n} className="cursor-pointer">
                <input className="peer sr-only" type="radio" name={key} value={n} aria-label={n+' of 5'} required checked={ratings[key]===n} onChange={()=>setRatings(prev=>({...prev,[key]:n}))}/>
                <span className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-amber-50 peer-checked:bg-amber-50 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-700">
                  <Star aria-hidden className={ratings[key]>=n?'fill-amber-400 text-amber-600':'text-slate-400'} size={26}/>
                </span></label>)}</div>
            </fieldset>)}
          </section>
          <section className={card+' space-y-4 text-sm font-semibold'}>
            <h2 className="text-lg font-bold">What could we improve?</h2>
            <label className="block">Category<select className={field} required name="category" defaultValue=""><option value="">Choose a category</option>{Object.entries(categories).map(([k,title])=><option key={k} value={k}>{title}</option>)}</select></label>
            <label className="block">Bug description (optional)<textarea className={field} maxLength={1000} name="description" rows={4} placeholder="What did you try, expect and see?"/></label>
            <label className="block">Feature suggestion (optional)<textarea className={field} maxLength={1000} name="suggestion" rows={3} placeholder="What would make this easier?"/></label>
            <label className="block">Tester alias (optional)<input className={field} name="alias" maxLength={32} pattern="[a-zA-Z0-9_ ]{0,32}" placeholder="A fictional nickname"/></label>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button className={button+' w-full'} disabled={busy}>{busy?'Sending…':'Submit feedback'}</button>
          </section>
        </form></>}
    </main><Footer/></div>
}

export function FeedbackAdmin(){
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [page,setPage]=useState(0)
  const [busy,setBusy]=useState(true)
  const [refresh,setRefresh]=useState(0)
  useEffect(()=>{
    let active=true
    apiRequest(endpoint+'?page='+page).then(result=>{
      if(active){setData(result);setError('')}
    }).catch(()=>{if(active)setError('Could not load the feedback inbox.')})
      .finally(()=>{if(active)setBusy(false)})
    return ()=>{active=false}
  },[page,refresh])
  async function update(id,status){
    setBusy(true)
    try{
      await apiRequest(endpoint+'/'+id,{method:'PATCH',body:{status}})
      setRefresh(v=>v+1)
    }catch{setError('Could not update feedback. Refresh and try again.');setBusy(false)}
  }
  return <section className={card+' mt-6 text-[#123b70]'}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">Beta feedback</h2><button className={button} disabled={busy} onClick={()=>{setBusy(true);setRefresh(v=>v+1)}}>Refresh feedback</button></div>
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    {data && <>
      <p className="my-4 font-semibold" aria-live="polite">{data.total} submissions · {data.openBugs} open bugs · {data.resolved} resolved</p>
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-5">{Object.entries(dimensions).map(([key,title])=>
        <div key={key} className="rounded-xl bg-teal-50 p-3"><dt className="text-xs text-slate-700">{title}</dt><dd className="text-xl font-bold">{data.total?data.averages[key].toFixed(2)+' / 5':'—'}</dd></div>)}</dl>
      <h3 className="mt-6 font-bold">Categories</h3>
      <div className="mt-2 flex flex-wrap gap-2">{Object.entries(categories).map(([key,title])=><span key={key} className="rounded-lg bg-slate-100 px-3 py-2 text-xs">{title} · {data.categories[key]||0}</span>)}</div>
      <h3 className="mt-6 font-bold">Recent feedback</h3>
      {!data.items.length && <p className="mt-2 text-sm">No submissions on this page.</p>}
      {data.items.map(item=><article key={item.id} className="mt-3 grid gap-3 rounded-xl border border-slate-200 p-4 text-sm sm:grid-cols-[1fr_12rem]">
        <div className="min-w-0 break-all space-y-2"><strong>#{item.id} · {categories[item.category]} · {item.alias||'Tester'}</strong>
          <p className="text-xs text-slate-600">{new Date(item.createdAt).toLocaleString()} · {Object.entries(dimensions).map(([k,title])=>title+' '+item[k]).join(' · ')}</p>
          {item.description && <p><b>Bug</b> — {item.description}</p>}
          {item.suggestion && <p><b>Suggestion</b> — {item.suggestion}</p>}</div>
        <label>Status<select className={field} disabled={busy} value={item.status} onChange={e=>update(item.id,e.target.value)}>{statuses.map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
      </article>)}
      <div className="mt-4 flex gap-4"><button disabled={busy||!page} onClick={()=>{setBusy(true);setPage(page-1)}} className="disabled:opacity-40">Previous</button><button disabled={busy||(page+1)*10>=data.total} onClick={()=>{setBusy(true);setPage(page+1)}} className="disabled:opacity-40">Next</button></div>
    </>}
  </section>
}
