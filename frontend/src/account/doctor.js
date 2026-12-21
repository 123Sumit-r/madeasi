export const visitNames = {
  REGULAR_OPD: 'Regular OPD', FOLLOW_UP: 'Follow-Up',
  TELECONSULT: 'Teleconsult', EMERGENCY_PRIORITY: 'Emergency Priority',
}

export const todayIST = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())

export function shift(date, days) {
  const next = new Date(date + 'T00:00:00Z')
  next.setUTCDate(next.getUTCDate() + days)
  return next.toISOString().slice(0, 10)
}

export function completion(profile) {
  const fields = [profile.fullName, profile.specialization, profile.qualification,
    profile.medicalLicenseNo, profile.experienceYears, profile.hospital, profile.consultationFee,
    profile.details.biography, profile.details.languages, profile.details.photo]
  return fields.filter(x => String(x ?? '').trim()).length * 10
}

export const primary = 'rounded-xl bg-[#123B70] px-4 py-2.5 font-bold text-white hover:bg-[#0f2e57] disabled:opacity-50'
export const secondary = 'rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50'
export const control = 'mt-1 block w-full min-w-0 rounded-xl border border-slate-300 bg-white p-2 text-base font-normal text-slate-900 focus:border-teal-600'
export const panel = 'rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xs sm:p-6'
