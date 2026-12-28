import { useEffect, useState } from 'react'
import { apiRequest } from '../services/apiClient'
import { shift, todayIST } from './doctor'
import { clinicRefreshDelay } from './queue'
import { dashboard, directory, calendarTopic, onRefresh, connectionSnapshot } from '../services/live'

export function usePatientCalendar(hospital, doctor, date) {
  const path = hospital && '/v1/doctors/hospital/' + hospital + '/calendar' +
    (doctor ? '?doctorId=' + doctor + (date && date >= todayIST() ? '&date=' + date : '') : '')
  const { value, ...rest } = useAutoRefresh(path, undefined, calendarTopic(hospital))
  return { calendar: value, ...rest }
}

export function useEmergencyUpdates(patientId, page = 0) {
  const path = patientId && '/v1/patients/me/emergency-updates?page=' + page
  return useAutoRefresh(path, patientId, dashboard)
}

export function useAutoRefresh(path, patientId, destination = directory) {
  const [result, setResult] = useState(null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!path) return
    let seq = 0
    let cutoff
    let request
    const load = async () => {
      const current = ++seq
      request?.abort()
      request = new AbortController()
      const requestController=request
      const timeout=setTimeout(()=>requestController.abort(),15000)
      const connection = connectionSnapshot()
      clearTimeout(cutoff)
      try {
        const value = await apiRequest(path,{signal:requestController.signal})
        if (current !== seq) return
        if (!value || typeof value !== 'object') throw Error('No update received. Retrying…')
        setResult({ path, version, patientId, value, receivedAt:performance.now(), connection })
        // Slot cutoffs and the IST date boundary need no database write.
        const now = Date.now()
        const dayDelay = clinicRefreshDelay(value) ??
          (Date.parse(shift(todayIST(), 1) + 'T00:00:00+05:30') - now + 250)
        const times = [value.next, ...(value.content || []).map(card => card.next)]
          .filter(Boolean).map(t => Date.parse(t + '+05:30') - now).filter(t => t > 0)
        // An idle socket does not guarantee a recent same-day estimate.
        const refreshLive = value.positions?.length && connection.phase==='connected' ? 60000 : Infinity
        cutoff = setTimeout(load, Math.min(dayDelay, refreshLive, ...times.map(t => t + 250)))
      } catch (err) {
        // A disconnected client already polls. Avoid a second retry on the same tick.
        if (current === seq && connectionSnapshot().phase==='connected') cutoff = setTimeout(load, 20000)
        if (current === seq) setResult(prev => ({
          ...(patientId && prev?.patientId === patientId && prev.path === path &&
            ![401,403].includes(err.status) ? prev : {}),
          path, version, patientId, error: err.name==='AbortError'?'Update timed out. Retrying…':err.message,
        }))
      } finally {
        clearTimeout(timeout)
      }
    }
    const initial = setTimeout(load, 0)
    const stop = onRefresh(destination, load)
    return () => {
      seq++
      request?.abort()
      clearTimeout(initial)
      clearTimeout(cutoff)
      stop()
    }
  }, [path, version, patientId, destination])
  const current = result?.path === path && result?.patientId === patientId &&
    (patientId || result?.version === version) ? result : null
  return { ...current, refresh: () => setVersion(v => v + 1) }
}
