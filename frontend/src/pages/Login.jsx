import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LogIn, ShieldCheck, Stethoscope, Lock, Mail, AlertCircle } from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

function Login() {
  const [role, setRole] = useState('patient') // 'patient' or 'staff'
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!identifier || !password) {
      setMessage('Please enter both identifier and password.')
      return
    }
    setMessage(
      `Demo Sign In successful as ${
        role === 'patient' ? 'Patient' : 'Hospital Staff'
      } (${identifier}). (Day 2 UI Mockup — no real auth).`
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8">
          {/* Header */}
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#123B70]/10 text-[#123B70]">
              <LogIn className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#123B70]">
              Sign In to MADEASI
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              One Identity. Every Health Journey.
            </p>
          </div>

          {/* Role Switcher Tabs */}
          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setRole('patient')
                setMessage('')
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${
                role === 'patient'
                  ? 'bg-white text-[#123B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4 text-[#13B8A6]" />
              Patient
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('staff')
                setMessage('')
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${
                role === 'staff'
                  ? 'bg-white text-[#123B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Stethoscope className="h-4 w-4 text-[#1685D4]" />
              Doctor / Staff
            </button>
          </div>

          {/* Alert Message Box */}
          {message && (
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs text-[#123B70]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#1685D4]" />
              <span>{message}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {role === 'patient'
                  ? '14-Digit Health ID or Mobile Number'
                  : 'Staff Email ID / Medical Registration Number'}
              </label>
              <div className="relative mt-1">
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    role === 'patient'
                      ? 'e.g. 9842-1029-4821 or 9876543210'
                      : 'doctor@hospital.org'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                  required
                />
                <Mail className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700">
                  Password
                </label>
                <a
                  href="#forgot"
                  onClick={(e) => {
                    e.preventDefault()
                    alert('Password reset functionality will be enabled with backend auth.')
                  }}
                  className="text-xs font-semibold text-[#1685D4] hover:underline"
                >
                  Forgot?
                </a>
              </div>
              <div className="relative mt-1">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                  required
                />
                <Lock className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              </div>
            </div>

            <div className="flex items-center">
              <input
                id="remember-me"
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-[#123B70] focus:ring-[#1685D4]"
              />
              <label
                htmlFor="remember-me"
                className="ml-2 block text-xs text-slate-600"
              >
                Remember this device for 30 days
              </label>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#123B70] py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#0f2e57]"
            >
              Sign In to MADEASI
            </button>
          </form>

          {/* Footer note & Register Link */}
          <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
            Don't have a Lifetime Health ID yet?{' '}
            <Link
              to="/register"
              className="font-bold text-[#1685D4] hover:underline"
            >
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
