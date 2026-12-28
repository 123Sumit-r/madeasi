import { useEffect, useState } from 'react'
import Footer from '../../components/Footer'
import Navbar from '../../components/Navbar'
import { useAuth } from '../../context/useAuth'
import { beta } from '../../beta/config'
import { FeedbackAdmin } from '../../beta/Feedback'
import { accounts } from '../../account/policy'
import { Billing } from '../../account/Billing'
import { DoctorReviews } from '../../account/DoctorApplications'
import { HospitalReviews } from '../../account/HospitalApplications'
import {
  loadSystemAdminData,
  updateUserActiveStatus,
  updateUserVerification,
} from '../../services/dashboardService'

function SystemAdminDashboard() {
  const { user } = useAuth()
  const [roleFilter, setRoleFilter] = useState('PATIENT')
  const [auditActionFilter, setAuditActionFilter] = useState('VIEW')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMessage, setActionMessage] = useState('')

  const reloadAdminData = async (nextRole = roleFilter, nextAction = auditActionFilter) => {
    const payload = await loadSystemAdminData(nextRole, nextAction)
    setData(payload)
  }

  useEffect(() => {
    let active = true

    loadSystemAdminData('PATIENT', 'VIEW')
      .then((payload) => {
        if (!active) return
        setData(payload)
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load system administration console')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleFilterChange = async (nextRole, nextAction) => {
    setRoleFilter(nextRole)
    setAuditActionFilter(nextAction)
    setError('')
    try {
      await reloadAdminData(nextRole, nextAction)
    } catch (err) {
      setError(err.message || 'Failed to apply admin filters')
    }
  }

  const handleToggleVerify = async (account) => {
    setError('')
    setActionMessage('')
    try {
      await updateUserVerification(account.id, !account.isVerified)
      await reloadAdminData()
      setActionMessage(
        `${account.email} marked ${!account.isVerified ? 'verified' : 'unverified'}.`
      )
    } catch (err) {
      setError(err.message || 'Could not update user verification')
    }
  }

  const handleToggleActive = async (account) => {
    setError('')
    setActionMessage('')
    try {
      await updateUserActiveStatus(account.id, !account.isActive)
      await reloadAdminData()
      setActionMessage(`${account.email} ${!account.isActive ? 'activated' : 'deactivated'}.`)
    } catch (err) {
      setError(err.message || 'Could not update user status')
    }
  }

  const users = data?.users || []
  const hospitals = data?.hospitals || []
  const auditLogs = data?.auditLogs || []

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFC]">
      <Navbar />

      <main className="flex-1 py-10 wrap-anywhere">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#123B70] to-[#0D9488] p-8 text-white shadow-lg">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              System Administration
            </span>
            <h1 className="mt-3 font-['Plus_Jakarta_Sans'] text-3xl font-extrabold">
              Platform Governance &amp; Audit Console
            </h1>
            <p className="mt-1 text-sm text-teal-100">Signed in as {user?.email}</p>
          </div>

          {beta && <FeedbackAdmin />}
          {accounts && !beta && <DoctorReviews />}
          {accounts && !beta && <HospitalReviews />}
          {accounts && !beta && <Billing system/>}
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
              Loading platform users, hospitals, and security audit logs...
            </div>
          ) : (
            <>
              <div className="mt-8 grid gap-5 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Users ({roleFilter})
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-[#123B70]">{users.length}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Registered Hospitals
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-teal-700">{hospitals.length}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Audit Events ({auditActionFilter})
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-slate-900">
                    {auditLogs.length}
                  </p>
                </div>
              </div>

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* User Accounts Management */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      Registered Users
                    </h2>
                    <select
                      value={roleFilter}
                      onChange={(e) => handleFilterChange(e.target.value, auditActionFilter)}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="PATIENT">PATIENT</option>
                      <option value="DOCTOR">DOCTOR</option>
                      <option value="HOSPITAL_ADMIN">HOSPITAL_ADMIN</option>
                      <option value="SYSTEM_ADMIN">SYSTEM_ADMIN</option>
                    </select>
                  </div>

                  {users.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      No accounts found for role {roleFilter}.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {users.map((account) => (
                        <div
                          key={account.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="wrap-anywhere font-bold text-slate-900">{account.email}</p>
                            {accounts && <p className="mt-1 font-semibold text-teal-800">
                              {account.emailVerified?'Email verified':account.role==='PATIENT'?'Email verification required':'Email unconfirmed'}
                            </p>}
                            <p className="text-slate-600">
                              ID #{account.id} • {account.role} •{' '}
                              {accounts?'Admin review · ':''}{account.isVerified ? 'Verified' : 'Unverified'} •{' '}
                              {account.isActive ? 'Active' : 'Suspended'}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleVerify(account)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              {accounts?'Admin review · ':''}{account.isVerified ? 'Unverify' : 'Verify'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(account)}
                              className={`rounded-lg px-2.5 py-1 font-semibold ${
                                account.isActive
                                  ? 'bg-red-50 text-red-700 hover:bg-red-100'
                                  : 'bg-teal-100 text-teal-800 hover:bg-teal-200'
                              }`}
                            >
                              {account.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Audit Logs */}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                      Security Audit Logs
                    </h2>
                    <select
                      value={auditActionFilter}
                      onChange={(e) => handleFilterChange(roleFilter, e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="VIEW">VIEW</option>
                      <option value="CREATE">CREATE</option>
                      <option value="UPDATE">UPDATE</option>
                      <option value="EXPORT">EXPORT</option>
                      <option value="ACCESS_DENIED">ACCESS_DENIED</option>
                      <option value="CONSENT_GRANTED">CONSENT_GRANTED</option>
                      <option value="CONSENT_REVOKED">CONSENT_REVOKED</option>
                    </select>
                  </div>

                  {auditLogs.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      No audit events logged for action {auditActionFilter}.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-2">
                      {auditLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">
                              {log.action} • {log.targetTable} (#{log.targetRecordId ?? '-'})
                            </span>
                            <span className="text-slate-500">
                              Actor #{log.actorUserId ?? 'SYSTEM'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-slate-600">{log.createdAt}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Hospitals Registry */}
              <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-slate-900">
                  Registered Hospitals ({hospitals.length})
                </h2>
                {hospitals.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No active hospitals found.</p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {hospitals.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-xs"
                      >
                        <p className="font-bold text-slate-900">{h.name}</p>
                        <p className="text-slate-600">
                          {h.city}, {h.state} • {h.hospitalType}
                        </p>
                        <p className="mt-1 text-slate-600">
                          Beds: {h.totalBeds ?? 0} • ICU: {h.availableIcuBeds ?? 0} •{' '}
                          {h.isVerified ? 'Verified' : 'Pending Verification'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default SystemAdminDashboard
