import { useState, useEffect, useRef } from 'react'
import { beta } from './config'
import { visitNames } from '../account/doctor'
import { getAvailableDoctorsByHospital, getAvailableSlots, bookAppointment, searchHospitals } from '../services/dashboardService'

const todayIso = () => new Date().toISOString().split('T')[0]
const formatSlotLabel = (slot) => (slot ? String(slot).slice(0, 5) : 'Walk-in')

// The original non-accounts builds do not include patient discovery.
export default function LegacyBooking({data, refreshDashboard, setActionMessage, setError, hospitals, setHospitals, setConsentForm}) {
  const [hospitalQuery, setHospitalQuery] = useState('')
  const [doctors, setDoctors] = useState([])
  const [slots, setSlots] = useState([])
  const slotRead = useRef(0)
  const [slotsLoaded, setSlotsLoaded] = useState(false)
  const [bookingForm, setBookingForm] = useState({
    hospitalId: String(hospitals[0]?.id || ''),
    doctorId: '',
    appointmentDate: todayIso(),
    slotTime: '',
    appointmentType: 'REGULAR_OPD',
    chiefComplaint: '',
  })
  const [bookingBusy, setBookingBusy] = useState(false)
  const visitTypes = Object.keys(visitNames)
  const visitType = visitTypes.includes(bookingForm.appointmentType) ? bookingForm.appointmentType : visitTypes[0]
  const [slotConflict, setSlotConflict] = useState(false)
  // The initial hospital is selected after the hospital search completes. Load its
  // doctors from the selected id as well as after a manual hospital change.
  useEffect(() => {
    if (!bookingForm.hospitalId) {
      return undefined
    }

    let active = true
    getAvailableDoctorsByHospital(Number(bookingForm.hospitalId))
      .then((list) => {
        if (active) setDoctors(list || [])
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load doctors for selected hospital')
      })

    return () => {
      active = false
    }
  }, [bookingForm.hospitalId, setError])

  const handleHospitalSearch = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const results = await searchHospitals(hospitalQuery.trim())
      setHospitals(results || [])
      setConsentForm((prev) =>
        results?.some((h) => String(h.id) === prev.hospitalId) ? prev : { ...prev, hospitalId: '' }
      )
      handleHospitalChange(results?.length ? String(results[0].id) : '')
      if (!results?.length) setError('No hospitals found. Try another name.')
    } catch (err) {
      setError(err.message || 'Hospital search failed')
    }
  }

  const handleHospitalChange = (hospitalId) => {
    slotRead.current++
    setSlotConflict(false)
    // The loading effect only runs when the hospital actually changes.
    if (hospitalId !== bookingForm.hospitalId) setDoctors([])
    setBookingForm((prev) => ({ ...prev, hospitalId, doctorId: '', slotTime: '' }))
    setSlots([])
    setSlotsLoaded(false)
  }

  const handleDoctorOrDateChange = async (nextHospitalId, nextDoctorId, nextDate) => {
    const read = ++slotRead.current
    setSlotConflict(false)
    setSlots([])
    setSlotsLoaded(false)
    if (!nextHospitalId || !nextDoctorId || !nextDate) return
    try {
      const openSlots = await getAvailableSlots(Number(nextHospitalId), Number(nextDoctorId), nextDate)
      if (slotRead.current !== read) return
      setSlots(openSlots || [])
      setSlotsLoaded(true)
    } catch (err) {
      if (slotRead.current === read) {
        setSlotsLoaded(true)
        setError(err.message || 'Failed to check available appointment slots')
      }
    }
  }

  const chooseDoctor = doctorId => {
    setBookingForm(prev => ({ ...prev, doctorId, slotTime: '' }))
    handleDoctorOrDateChange(bookingForm.hospitalId, doctorId, bookingForm.appointmentDate)
  }

  const chooseDate = appointmentDate => {
    setBookingForm(prev => ({ ...prev, appointmentDate, slotTime: '' }))
    handleDoctorOrDateChange(bookingForm.hospitalId, bookingForm.doctorId, appointmentDate)
  }

  const handleBookAppointment = async (e) => {
    e.preventDefault()
    if (!data?.patient?.id) return
    if (!bookingForm.hospitalId || !bookingForm.doctorId || !bookingForm.appointmentDate) {
      setError('Select a hospital, doctor, and appointment date before booking.')
      return
    }
    setBookingBusy(true)
    setError('')
    setActionMessage('')
    try {
      const created = await bookAppointment({
        patientId: data.patient.id,
        hospitalId: Number(bookingForm.hospitalId),
        doctorId: Number(bookingForm.doctorId),
        appointmentDate: bookingForm.appointmentDate,
        slotTime: bookingForm.slotTime || null,
        appointmentType: visitType,
        isEmergencyPriority: visitType === 'EMERGENCY_PRIORITY',
        chiefComplaint: beta ? 'Demo visit' : bookingForm.chiefComplaint.trim() || 'General consultation',
      })
      await refreshDashboard()
      await handleDoctorOrDateChange(
        bookingForm.hospitalId,
        bookingForm.doctorId,
        bookingForm.appointmentDate
      )
      setBookingForm((prev) => ({ ...prev, slotTime: '', chiefComplaint: '' }))
      setActionMessage(
        `Appointment booked cleanly for ${created.appointmentDate} (Token #${created.tokenNumber ?? '-'}).`
      )
    } catch (err) {
      if ((err.status === 409) && bookingForm.slotTime) {
        setBookingForm((prev) => ({ ...prev, slotTime: '' }))
        await handleDoctorOrDateChange(
          bookingForm.hospitalId,
          bookingForm.doctorId,
          bookingForm.appointmentDate
        )
        if (err.status === 409) setSlotConflict(true)
        else setError(err.message)
      } else {
        setError(err.message || 'Could not book appointment')
      }
    } finally {
      setBookingBusy(false)
    }
  }

  return (
  <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
      Book Outpatient Appointment
    </h2>
    <p className="mt-1 text-xs text-slate-500">
      {beta ? 'Fictional providers · Daily 09:00–17:00 · 30-minute demo visits.' : 'Search for a hospital, choose a doctor and select an open slot.'}
    </p>

    <form onSubmit={handleHospitalSearch} className="mt-4 flex gap-2">
      <input
        type="text"
        value={hospitalQuery}
        onChange={(e) => setHospitalQuery(e.target.value)}
        placeholder="Search hospital name..."
        className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
      />
      <button
        type="submit"
        className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
      >
        Search
      </button>
    </form>

    <form onSubmit={handleBookAppointment} className="mt-4 space-y-3">
      <div>
        <label className="block text-xs font-semibold text-slate-600">Hospital</label>
        <select
          value={bookingForm.hospitalId}
          onChange={(e) => handleHospitalChange(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Select hospital</option>
          {hospitals.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name} ({h.city})
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-600">
            Doctor
          </label>
          <select
            value={bookingForm.doctorId}
            aria-label="Doctor"
            onChange={e => chooseDoctor(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select doctor</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.fullName} — {d.specialization}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">Date</label>
          <input
            type="date"
            min={todayIso()}
            value={bookingForm.appointmentDate}
            aria-label="Appointment date"
            onChange={e => chooseDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {bookingForm.doctorId && (
        <div>
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-600">
              Available Slots
            </label>
            <button
              type="button"
              onClick={() =>
                handleDoctorOrDateChange(
                  bookingForm.hospitalId,
                  bookingForm.doctorId,
                  bookingForm.appointmentDate
                )
              }
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Refresh Slots
            </button>
          </div>
          {slots.length === 0 ? (
            <p className="mt-1 text-xs text-slate-500">
              {!bookingForm.appointmentDate || bookingForm.appointmentDate < todayIso()
                  ? 'Choose today or a future date.'
                  : slotsLoaded ? 'No open slots on this date.' : 'Loading available slots…'}
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {slots.map((slot) => {
                const selected = bookingForm.slotTime === slot
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      setSlotConflict(false)
                      setBookingForm((prev) => ({ ...prev, slotTime: slot }))
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      selected
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400'
                    }`}
                  >
                    {formatSlotLabel(slot)}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-600">
            Visit Type
          </label>
          <select
            value={visitType}
            onChange={(e) =>
              setBookingForm((prev) => ({
                ...prev,
                appointmentType: e.target.value,
              }))
            }
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {visitTypes.filter(key => !beta || key !== 'EMERGENCY_PRIORITY')
              .map(key => <option key={key} value={key}>{visitNames[key]}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">
            {beta ? 'Simulation' : 'Chief Complaint'}
          </label>
          <input
            type="text"
            readOnly={beta}
            value={beta ? 'Demo visit' : bookingForm.chiefComplaint}
            onChange={(e) =>
              setBookingForm((prev) => ({
                ...prev,
                chiefComplaint: e.target.value,
              }))
            }
            placeholder="Reason for visit"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {slotConflict && (
        <p role="alert" className="text-sm font-medium text-red-700">
          That slot is no longer available. Choose another time.
        </p>
      )}
      <button
        type="submit"
        disabled={bookingBusy || slotConflict || !data?.patient?.id}
        className="w-full rounded-xl bg-[#123B70] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0f2e57] disabled:opacity-60"
      >
        {bookingBusy ? 'Booking...' : 'Confirm Appointment'}
      </button>
    </form>
  </section>
  )
}
