import { useEffect, useState } from 'react'
import { apiRequest } from '../services/apiClient'
import { todayIST } from './doctor'

export function usePatientCalendar(hospital, doctor, date) {
  const path = hospital && '/v1/doctors/hospital/' + hospital + '/calendar' +
    (doctor ? '?doctorId=' + doctor + (date && date >= todayIST() ? '&date=' + date : '') : '')
  const { value, ...rest } = useAutoRefresh(path)
  return { calendar: value, ...rest }
}

export function useEmergencyUpdates(patientId) {
  const path = patientId && '/v1/patients/me/emergency-updates'
  return useAutoRefresh(path, patientId)
}

function useAutoRefresh(path, patientId) {
  const [result, setResult] = useState(null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!path) return
    let seq = 0
    const load = async () => {
      const current = ++seq
      try {
        const value = await apiRequest(path)
        if (patientId && value.notices.length) {
          // A withdrawal or a move from another session can restore the ordinary queue status.
          const page = await apiRequest('/v1/appointments/patient/' + patientId + '?size=15')
          value.appointments = page.content
        }
        if (current === seq) setResult({ path, version, patientId, value })
      } catch (err) {
        if (current === seq) setResult(prev => ({
          path, version, patientId, error: err.message,
          value: patientId && prev?.patientId === patientId ? prev.value : undefined,
        }))
      }
    }
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, 20000)
    window.addEventListener('focus', load)
    return () => {
      seq++
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [path, version, patientId])
  const current = result?.path === path && result?.patientId === patientId && result?.version === version ? result : null
  return { ...current, refresh: () => setVersion(v => v + 1) }
}
