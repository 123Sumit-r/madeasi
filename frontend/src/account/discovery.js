import { shift, todayIST, visitNames } from './doctor.js'

export const consultationLabel = value => ({REGULAR_OPD:'In-person', TELECONSULT:'Online'})[value] || visitNames[value]

export function locationOptions(hospitals) {
  return [...new Set(['city','locality','pin'].flatMap(field =>
    hospitals.map(h => h[field]).filter(Boolean)))]
}

export function filterChoices(options, doctors) {
  const hospitals = options?.hospitals || []
  const unique = key => [...new Set(hospitals.map(h => h[key]).filter(Boolean))].sort()
  const city = { name:'city', title:'City', all:'All Cities', values:doctors ? options?.doctorCities || [] : unique('city') }
  return doctors ? [city,
    {name:'availability',title:'Availability',all:'All',values:['today','tomorrow']},
    {name:'language',title:'Language',all:'All Languages',values:options?.languages || []},
    {name:'visit',title:'Consultation Type',all:'All Types',values:options?.visits || []},
  ] : [{name:'location',title:'City or location',all:'All Cities',values:unique('city')},
    {name:'type',title:'Hospital Type',all:'All Types',values:unique('type')}]
}

function filterDate({availability, date}, today) {
  if (availability === 'today') return today
  if (availability === 'tomorrow') return shift(today, 1)
  if (availability === 'custom') return date
}

export function searchPath(tab, filters, page, today = todayIST()) {
  const params = new URLSearchParams({ page, size: 6 })
  const rest = { ...filters, availability: '', date: filterDate(filters, today) || '' }
  for (const [key, value] of Object.entries(rest)) {
    if (String(value).trim()) params.set(key, String(value).trim())
  }
  return '/v1/search/' + tab + '?' + params
}

export function bookingTarget(doctor, filters, book, today = todayIST()) {
  const { id, hospitalId, hospital, city } = doctor
  const date = filterDate(filters, today)
  return { discovery: { id, hospitalId, hospital, city, book, visit: filters.visit,
    date: date || (book ? doctor.next?.slice(0,10) : today) } }
}
