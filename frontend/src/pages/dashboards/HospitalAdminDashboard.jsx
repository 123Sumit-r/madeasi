import { beta } from '../../beta/config'
import { Billing } from '../../account/Billing'
import { todayIST } from '../../account/doctor'
import { money } from '../../account/payment'
import { accounts } from '../../account/policy'
import LabSettings from '../../account/LabSettings'
import ReceptionSettings from '../../account/ReceptionSettings'
import { DoctorManagement } from '../../account/DoctorApplications'
import { HospitalAccess } from '../../account/HospitalApplications'
import { useEffect, useState } from 'react'
import Footer from '../../components/Footer'
import Navbar from '../../components/Navbar'
import { useAuth } from '../../context/useAuth'
import { apiRequest } from '../../services/apiClient'
import { dashboard, onRefresh } from '../../services/live'
import {
  createHospitalService,
  loadHospitalAdminData,
  toggleDoctorAvailability,
  updateHospitalBedCapacity,
  updateHospitalServiceAvailability,
} from '../../services/dashboardService'

const todayIso = () => new Date().toISOString().split('T')[0]

function HospitalAdminDashboard() {
  return accounts && !beta ? <HospitalAccess Operations={Operations}/> : <Operations/>
}

function Operations({ application }) {
  const [orders,setOrders]=useState()
  const { user, liveEnabled } = useAuth()
  const [selectedDate, setSelectedDate] = useState(todayIso())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncFailed, setSyncFailed] = useState(false)
  const [actionMessage, setActionMessage] = useState('')

  const [bedForm, setBedForm] = useState({
    totalBeds: '',
    availableIcuBeds: '',
    emergencyAvailable: false,
  })
  const [savingBeds, setSavingBeds] = useState(false)

  const [serviceForm, setServiceForm] = useState({
    serviceName: '',
    department: '',
    availableSlots: '10',
    baseFee: '500',
    operatingHours: '09:00-17:00',
  })
  const [creatingService, setCreatingService] = useState(false)

  const syncFromPayload = (payload) => {
    setData(payload)
    if (payload?.selectedHospital) {
      setBedForm({
        totalBeds: String(payload.selectedHospital.totalBeds ?? 0),
        availableIcuBeds: String(payload.selectedHospital.availableIcuBeds ?? 0),
        emergencyAvailable: Boolean(payload.selectedHospital.emergencyAvailable),
      })
    }
  }

  const refreshData = async (dateValue = selectedDate) => {
    if (!user?.id) return
    const payload = await loadHospitalAdminData(user.id, dateValue)
    syncFromPayload(payload)
  }

  useEffect(() => {
    if (!user?.id) return
    let active = true

    loadHospitalAdminData(user.id, todayIso())
      .then((payload) => {
        if (!active) return
        syncFromPayload(payload)
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load hospital administration data')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [user?.id])

  const hospitalId = data?.selectedHospital?.id
  useEffect(() => {
    if (!liveEnabled || !hospitalId) return
    let seq = 0
    let retry
    const load = async () => {
      clearTimeout(retry)
      const read = ++seq
      try {
        const [visits, staff] = await Promise.all([
          apiRequest(`/v1/appointments/hospital/${hospitalId}?date=${selectedDate}&size=20`),
          apiRequest(`/v1/doctors/hospital/${hospitalId}?size=20`),
        ])
        if (seq !== read) return
        setSyncFailed(false)
        setData(prev => ({ ...prev, appointments: visits.content, doctors: staff.content }))
      } catch {
        if (read !== seq) return
        setSyncFailed(true)
        retry = setTimeout(load, 20000)
      }
    }
    load()
    const stop = onRefresh(dashboard, load)
    return () => { seq++; clearTimeout(retry); stop() }
  }, [liveEnabled, hospitalId, selectedDate])

  const handleDateChange = async (nextDate) => {
    setSelectedDate(nextDate)
    setError('')
    try {
      await refreshData(nextDate)
    } catch (err) {
      setError(err.message || 'Failed to refresh hospital appointments for selected date')
    }
  }

  const handleSaveBedCapacity = async (e) => {
    e.preventDefault()
    if (!data?.selectedHospital?.id) return
    setSavingBeds(true)
    setError('')
    setActionMessage('')
    try {
      await updateHospitalBedCapacity(data.selectedHospital.id, {
        totalBeds: Number(bedForm.totalBeds),
        availableIcuBeds: Number(bedForm.availableIcuBeds),
        emergencyAvailable: bedForm.emergencyAvailable,
      })
      await refreshData()
      setActionMessage('Bed and ICU capacity updated cleanly.')
    } catch (err) {
      setError(err.message || 'Failed to update hospital bed capacity')
    } finally {
      setSavingBeds(false)
    }
  }

  const handleToggleDoctor = async (doctor) => {
    setError('')
    setActionMessage('')
    try {
      await toggleDoctorAvailability(doctor.id, !doctor.isAvailable)
      await refreshData()
      setActionMessage(
        `${doctor.fullName} marked ${!doctor.isAvailable ? 'available' : 'unavailable'}.`
      )
    } catch (err) {
      setError(err.message || 'Could not update doctor availability')
    }
  }

  const handleCreateService = async (e) => {
    e.preventDefault()
    if (!data?.selectedHospital?.id) return
    if (!serviceForm.serviceName.trim() || !serviceForm.department.trim()) {
      setError('Service name and department are required.')
      return
    }
    setCreatingService(true)
    setError('')
    setActionMessage('')
    try {
      await createHospitalService({
        hospitalId: data.selectedHospital.id,
        serviceName: serviceForm.serviceName.trim(),
        department: serviceForm.department.trim(),
        isAvailable: true,
        availableSlots: Number(serviceForm.availableSlots) || 0,
        baseFee: Number(serviceForm.baseFee) || 0,
        operatingHours: serviceForm.operatingHours.trim() || '09:00-17:00',
      })
      await refreshData()
      setServiceForm({
        serviceName: '',
        department: '',
        availableSlots: '10',
        baseFee: '500',
        operatingHours: '09:00-17:00',
      })
      setActionMessage('Hospital service and department added cleanly.')
    } catch (err) {
      setError(err.message || 'Failed to add hospital service')
    } finally {
      setCreatingService(false)
    }
  }

  const handleToggleService = async (service) => {
    setError('')
    setActionMessage('')
    try {
      await updateHospitalServiceAvailability(service.id, {
        available: !service.isAvailable,
        availableSlots: service.availableSlots,
        baseFee: service.baseFee,
      })
      await refreshData()
      setActionMessage(
        `${service.serviceName} marked ${!service.isAvailable ? 'available' : 'paused'}.`
      )
    } catch (err) {
      setError(err.message || 'Failed to update hospital service availability')
    }
  }

  const hospital = data?.selectedHospital
  const billing=accounts && !beta
  const collected=orders?.filter(o=>o.hospital_id===hospital?.id && o.captured_at && o.day===todayIST())
  const doctors = data?.doctors || []
  const services = data?.services || []
  const appointments = data?.appointments || []
  const payments = data?.payments || []

  const successfulPayments = payments.filter((p) => p.status === 'SUCCESS')
  const totalRevenue = successfulPayments.reduce((acc, p) => acc + Number(p.amount || 0), 0)

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFC]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#123B70] to-[#0D9488] p-8 text-white shadow-lg">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              Hospital Administration
            </span>
            <h1 className="mt-3 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold">
              {hospital?.name || 'Hospital Operations Portal'}
            </h1>
            <p className="mt-1 text-sm text-teal-100">
              {hospital
                ? `${hospital.city}, ${hospital.state} • Reg #${hospital.registrationNumber}`
                : user?.email}
            </p>
          </div>

          {application}
          {hospital && accounts && !beta && <LabSettings key={'lab-'+hospital.id} hospital={hospital.id}/>}
          {hospital && accounts && !beta && <ReceptionSettings key={hospital.id} hospital={hospital.id}/>}
          {hospital && billing && <Billing key={'billing-'+hospital.id} site={hospital.id} onOrders={setOrders}/>}
          {hospital && application && accounts && !beta && <DoctorManagement hospital={hospital.id}/>}
          {syncFailed && <p role="status" className="mt-4 text-sm text-amber-800">
            Appointment updates delayed. Retrying automatically.
          </p>}
          {error && (
            <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {actionMessage && (
            <div className="mt-6 rounded-2xl border border-teal-200 bg-teal-50 px-5 py-4 text-sm text-teal-800">
              {actionMessage}
            </div>
          )}

          {loading ? (
            <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
              Loading hospital operations...
            </div>
          ) : !hospital ? (
            <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
              No hospital profile is assigned to this administrator account yet.
            </div>
          ) : (
            <>
              <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">Total Beds</p>
                  <p className="mt-2 text-3xl font-extrabold text-[#123B70]">
                    {hospital.totalBeds ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Available ICU Beds
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-teal-700">
                    {hospital.availableIcuBeds ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Doctors &amp; Services
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-slate-900">
                    {doctors.length} / {services.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    {billing?'Collected today · IST':'Recent collections'}
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-emerald-700">
                    {billing?(collected?money(collected.reduce((sum,r)=>sum+r.fee_paise,0)):'—'):'₹'+totalRevenue.toLocaleString('en-IN')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {billing?'Includes test payments · Before refunds':successfulPayments.length+' successful transactions'}
                  </p>
                </div>
              </div>

              {/* Bed & ICU Capacity Management */}
              {!beta && <form
                onSubmit={handleSaveBedCapacity}
                className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                  Bed &amp; ICU Capacity Management
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600">Total Beds</label>
                    <input
                      type="number"
                      min="0"
                      value={bedForm.totalBeds}
                      onChange={(e) =>
                        setBedForm((prev) => ({ ...prev, totalBeds: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600">
                      Available ICU Beds
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={bedForm.availableIcuBeds}
                      onChange={(e) =>
                        setBedForm((prev) => ({ ...prev, availableIcuBeds: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={bedForm.emergencyAvailable}
                        onChange={(e) =>
                          setBedForm((prev) => ({
                            ...prev,
                            emergencyAvailable: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      Emergency Care Accepting Patients
                    </label>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingBeds}
                  className="mt-4 rounded-xl bg-[#123B70] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0f2e57] disabled:opacity-60"
                >
                  {savingBeds ? 'Saving...' : 'Update Bed Capacity'}
                </button>
              </form>}

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* Doctors Management */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Hospital Doctors ({doctors.length})
                  </h2>
                  {doctors.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No doctors registered.</p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {doctors.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">{doc.fullName}</p>
                            <p className="text-slate-600">
                              {doc.specialization} • {doc.department}
                            </p>
                          </div>
                          {!beta && <button
                            type="button"
                            onClick={() => handleToggleDoctor(doc)}
                            className={`rounded-lg px-3 py-1 font-bold ${
                              doc.isAvailable
                                ? 'bg-teal-100 text-teal-800 hover:bg-teal-200'
                                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                            }`}
                          >
                            {doc.isAvailable ? 'Available' : 'Paused'}
                          </button>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Hospital Services & Departments */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    Services &amp; Departments ({services.length})
                  </h2>
                  {!beta && <form onSubmit={handleCreateService} className="mt-3 grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={serviceForm.serviceName}
                      onChange={(e) =>
                        setServiceForm((prev) => ({ ...prev, serviceName: e.target.value }))
                      }
                      placeholder="Service name (e.g. ECG)"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={serviceForm.department}
                      onChange={(e) =>
                        setServiceForm((prev) => ({ ...prev, department: e.target.value }))
                      }
                      placeholder="Department (e.g. Cardiology)"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      value={serviceForm.availableSlots}
                      onChange={(e) =>
                        setServiceForm((prev) => ({ ...prev, availableSlots: e.target.value }))
                      }
                      placeholder="Slots"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      value={serviceForm.baseFee}
                      onChange={(e) =>
                        setServiceForm((prev) => ({ ...prev, baseFee: e.target.value }))
                      }
                      placeholder="Base fee"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={creatingService}
                      className="sm:col-span-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                    >
                      {creatingService ? 'Adding Service...' : 'Add Hospital Service'}
                    </button>
                  </form>}

                  {services.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No clinical services configured.</p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {services.map((svc) => (
                        <div
                          key={svc.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {svc.serviceName} ({svc.department})
                            </p>
                            <p className="text-slate-600">
                              Slots: {svc.availableSlots ?? 0} • Fee: ₹{svc.baseFee ?? 0}
                            </p>
                          </div>
                          {!beta && <button
                            type="button"
                            onClick={() => handleToggleService(svc)}
                            className={`rounded-lg px-3 py-1 font-bold ${
                              svc.isAvailable
                                ? 'bg-teal-100 text-teal-800 hover:bg-teal-200'
                                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                            }`}
                          >
                            {svc.isAvailable ? 'Active' : 'Disabled'}
                          </button>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* Hospital Appointments Overview */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      Appointments Overview ({appointments.length})
                    </h2>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-1 text-xs"
                    />
                  </div>
                  {appointments.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      No appointments recorded for {selectedDate}.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {appointments.map((appt) => (
                        <div
                          key={appt.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {appt.queueToken || 'Appointment #'+appt.id} • Doctor #{appt.doctorId} • Patient #
                              {appt.patientId}
                            </p>
                            <p className="text-slate-600">
                              {appt.slotTime ? String(appt.slotTime).slice(0, 5) : 'Walk-in'} •{' '}
                              {appt.chiefComplaint || 'OPD Visit'}
                            </p>
                          </div>
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-semibold text-slate-700">
                            {appt.status}
                          </span>

                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Payment Statistics & Ledger */}
                {(!billing || payments.length>0) && <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                    {billing?'Earlier payments':'Recent Payments'} ({payments.length})
                  </h2>
                  {payments.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No payments logged yet.</p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {payments.map((pay) => (
                        <div
                          key={pay.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {pay.paymentCategory} • {pay.currency} {pay.amount}
                            </p>
                            <p className="text-slate-600">
                              Ref: {pay.paymentReference} • Patient #{pay.patientId}
                            </p>
                          </div>
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-semibold text-slate-700">
                            {pay.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>}
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default HospitalAdminDashboard
