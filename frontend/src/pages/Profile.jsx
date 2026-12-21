import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, RefreshCw, LogOut, User as UserIcon } from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { useAuth } from '../context/useAuth'
import { accounts } from '../account/policy'
import { beta } from '../beta/config'
import PatientProfile from '../account/PatientProfile'
import DoctorProfile from '../account/DoctorProfile'
import { EmailBadge } from '../account/Verification'
import { getDashboardPathForRole, getRoleLabel } from '../utils/authRoutes'

function Profile() {
  const { user, refreshUser, logout } = useAuth()
  const [refreshing, setRefreshing] = useState(false)
  const patient = accounts && !beta && user?.role === 'PATIENT'
  const doctor = accounts && !beta && user?.role === 'DOCTOR'

  const handleRefresh = async () => {
    setRefreshing(true)
    await refreshUser()
    setRefreshing(false)
  }

  const accountCard = (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#123B70] text-white">
                  <UserIcon className="h-7 w-7" />
                </div>
                <div>
                  <h1 className="wrap-anywhere text-xl font-bold text-[#123B70]">{user?.email}</h1>
                  {accounts && <EmailBadge user={user}/>}
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#13B8A6]/15 px-2.5 py-0.5 text-xs font-semibold text-[#13B8A6]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {getRoleLabel(user?.role)} ({user?.role})
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  Sync /auth/me
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="font-semibold text-slate-500">User ID</dt>
                <dd className="mt-1 font-mono text-sm font-bold text-[#123B70]">{user?.id}</dd>
              </div>
              {!patient && <div className="rounded-xl bg-slate-50 p-4">
                <dt className="font-semibold text-slate-500">Mobile Phone</dt>
                <dd className="mt-1 text-sm font-bold text-[#123B70]">{user?.phone}</dd>
              </div>}
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="font-semibold text-slate-500">Account Active</dt>
                <dd className="mt-1 text-sm font-bold text-[#123B70]">
                  {user?.isActive ? 'Yes' : 'Disabled'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="font-semibold text-slate-500">{accounts?'Administrative review':'Verification Status'}</dt>
                <dd className="mt-1 text-sm font-bold text-[#123B70]">
                  {user?.isVerified ? 'Verified' : 'Pending Verification'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="font-semibold text-slate-500">Last Login</dt>
                <dd className="mt-1 text-sm font-medium text-slate-700">
                  {user?.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Current session'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="font-semibold text-slate-500">Member Since</dt>
                <dd className="mt-1 text-sm font-medium text-slate-700">
                  {user?.createdAt ? new Date(user.createdAt).toLocaleString() : '—'}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex justify-end">
              <Link
                to={getDashboardPathForRole(user?.role)}
                className="rounded-xl bg-[#123B70] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0f2e57]"
              >
                Return to Portal Dashboard
              </Link>
            </div>
          </div>
  )
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
      <Navbar />
      <main className="flex-1 py-10">
        <div className={`mx-auto px-4 sm:px-6 lg:px-8 ${patient || doctor ? 'max-w-5xl' : 'max-w-3xl'}`}>
          {patient || doctor ? <>
            {doctor ? <DoctorProfile key={user.id}/> : <PatientProfile key={user.id} user={user} />}
            <details className="mt-6">
              <summary className="mb-3 cursor-pointer text-sm font-bold">Account details and sign out</summary>
              {accountCard}
            </details>
          </> : accountCard}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default Profile
