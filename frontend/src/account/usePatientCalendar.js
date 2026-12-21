import { useEffect, useState } from 'react'
import { apiRequest } from '../services/apiClient'
import { shift, todayIST } from './doctor'
import { dashboard, directory, calendarTopic, onRefresh } from '../services/live'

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
    const load = async () => {
      const current = ++seq
      clearTimeout(cutoff)
      try {
        const value = await apiRequest(path)
        if (current !== seq) return
        setResult({ path, version, patientId, value })
        // Slot cutoffs and the IST date boundary need no database write.
        const midnight = Date.parse(shift(todayIST(), 1) + 'T00:00:00+05:30')
        const times = [value.next, ...(value.content || []).map(card => card.next)]
          .filter(Boolean).map(t => Date.parse(t + '+05:30')).filter(t => t > Date.now())
        cutoff = setTimeout(load, Math.min(midnight, ...times) - Date.now() + 250)
      } catch (err) {
        if (current === seq) cutoff = setTimeout(load, 20000)
        if (current === seq) setResult(prev => ({
          path, version, patientId, error: err.message,
          value: patientId && prev?.patientId === patientId && prev.path === path ? prev.value : undefined,
        }))
      }
    }
    const initial = setTimeout(load, 0)
    const stop = onRefresh(destination, load)
    return () => {
      seq++
      clearTimeout(initial)
      clearTimeout(cutoff)
      stop()
    }
  }, [path, version, patientId, destination])
  const current = result?.path === path && result?.patientId === patientId &&
    (patientId || result?.version === version) ? result : null
  return { ...current, refresh: () => setVersion(v => v + 1) }
}
