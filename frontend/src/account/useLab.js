import { useEffect, useState } from 'react'
import { apiRequest } from '../services/apiClient'
import { dashboard, onRefresh } from '../services/live'
export const root = '/v1/lab'
export const title = 'text-lg font-extrabold text-[#123B70]'
export const grid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'
export const errorStyle = 'rounded-xl bg-red-50 p-3 text-sm text-red-800'
export const post = (path,body,method='POST') => apiRequest(root+path,{body,method})

export function useLab(path,phone) {
  const [state,setState] = useState({})
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    if (!path) return
    let seq = 0
    async function load() {
      const current = ++seq
      try {
        const data = phone ? await post(path,{phone}) : await apiRequest(root+path)
        if (current===seq) setState({path,phone,data})
      } catch (err) {
        if (current===seq) setState({path,phone,error:err.message})
      }
    }
    load()
    const stop = onRefresh(dashboard,load)
    return () => {seq++; stop()}
  },[path,phone,revision])
  return {...(state.path===path && state.phone===phone ? state : {}),refresh:()=>setRevision(n=>n+1)}
}


export async function download(id,query,file,print=false) {
  const blob=await apiRequest(root+'/reports/'+id+'/download?'+query+(file?'&file='+file.id:''),{download:true})
  const url=URL.createObjectURL(blob)
  if (print) {
    const frame=document.createElement('iframe')
    frame.style.cssText='position:fixed;width:1px;height:1px;bottom:0;border:none'
    frame.onload=()=>frame.contentWindow.print()
    frame.src=url
    document.body.appendChild(frame)
    setTimeout(()=>frame.remove(),120000)
  } else {
    const link=document.createElement('a')
    link.href=url
    link.download='MADEASI-'+(file?.id || 'report-'+id)+'.'+blob.type.split('/')[1]
    link.click()
  }
  setTimeout(()=>URL.revokeObjectURL(url),120000)
}

