import PasswordInput from '../account/PasswordInput'
import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { LogIn, ShieldCheck, Stethoscope, Lock, Mail, AlertCircle, Loader2 } from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { useAuth } from '../context/useAuth'
import { beta } from '../beta/config'
import { accounts } from '../account/policy'
import { postLoginPath } from '../utils/authRoutes'

function Login() {
  const location = useLocation()
  const doctorVerified = accounts && !beta && location.state?.doctorEmailVerified === true
  const [accountTab, setAccountTab] = useState(doctorVerified || location.state?.staff ? 'staff' : 'patient')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [changing,setChanging] = useState(false)
  const [replacement,setReplacement] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { isAuthenticated, user, login } = useAuth()

  if (isAuthenticated && user) {
    return <Navigate to={postLoginPath(user, location.state?.from, accounts && !beta)} replace />
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const trimmedIdentifier = identifier.trim()
    if (!trimmedIdentifier || !password) {
      setErrorMessage('Please enter both your email/phone identifier and password.')
      return
    }

    setErrorMessage('')
    setSubmitting(true)
    try {
      await login({ identifier: trimmedIdentifier, password, newPassword: changing ? replacement : undefined })
    } catch (error) {
      if (error?.message === 'Change your temporary password to continue.') setChanging(true)
      setErrorMessage(
        error?.message || 'Unable to sign in. Please verify your credentials and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:px-8 sm:py-7">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#123B70]/10 text-[#123B70]">
              <LogIn className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#123B70]">
              Sign In to MADEASI
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {beta ? 'Use only your generated demo login or an assigned staff account.' : 'One Identity. Every Health Journey.'}
            </p>
          </div>

          {doctorVerified && <p role="status" className="mt-4 rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900">
            <strong className="block">Email verified successfully.</strong>
            Sign in with your doctor account to continue onboarding.
          </p>}

          <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              aria-pressed={accountTab === 'patient'}
              onClick={() => {
                setAccountTab('patient')
                setErrorMessage('')
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${accountTab === 'patient'
                  ? 'bg-white text-[#123B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <ShieldCheck className="h-4 w-4 text-[#13B8A6]" />
              Patient
            </button>
            <button
              type="button"
              aria-pressed={accountTab === 'staff'}
              onClick={() => {
                setAccountTab('staff')
                setErrorMessage('')
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${accountTab === 'staff'
                  ? 'bg-white text-[#123B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Stethoscope className="h-4 w-4 text-[#1685D4]" />
              Doctor / Admin{accounts && !beta && ' / Reception'}
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-xs font-bold text-slate-700"
              >
                {accountTab === 'patient'
                  ? 'Registered Email or Mobile Number'
                  : 'Staff Email ID or Mobile Number'}
              </label>
              <div className="relative mt-1">
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => { setIdentifier(e.target.value); setChanging(false); setReplacement('') }}
                  placeholder={
                    beta ? 'Your demo email' : accountTab === 'patient'
                      ? 'Email or mobile number'
                      : 'doctor@hospital.org'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                  required
                />
                <Mail className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <label htmlFor="login-password" className="text-slate-700">Password</label>
                {accounts && <Link to="/forgot-password" className="text-teal-700 hover:underline">Forgot Password?</Link>}
              </div>
              <div className="relative mt-1">
                <PasswordInput
                  id="login-password"
                  label="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                  required
                />
                <Lock className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              </div>
            </div>

            {changing && <label className="block text-sm font-bold">Choose a new password
              <input className="mt-1 w-full rounded-xl border border-slate-300 p-3" required type="password"
                autoComplete="new-password" value={replacement} onChange={e=>setReplacement(e.target.value)}/>
            </label>}
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#123B70] py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#0f2e57] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                changing ? 'Change password and sign in' : 'Sign In to MADEASI'
              )}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
            Don't have a MADEASI account yet?{' '}
            <Link to="/register" className="font-bold text-[#1685D4] hover:underline">
              Register Here
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default Login
