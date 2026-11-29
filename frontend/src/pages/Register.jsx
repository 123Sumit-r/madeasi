import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck,
  User,
  Phone,
  Calendar,
  Lock,
  Heart,
  CheckCircle,
  Sparkles,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

function Register() {
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    dob: '',
    gender: 'Male',
    bloodGroup: 'O+',
    password: '',
    confirmPassword: '',
  })

  const [registeredId, setRegisteredId] = useState(null)
  const [error, setError] = useState('')

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match!')
      return
    }
    setError('')
    // Simulate generation of unique 14-digit Health ID
    const randomSuffix = Math.floor(1000 + Math.random() * 9000)
    setRegisteredId(`MID-2026-${randomSuffix}-7812`)
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
      <Navbar />

      <main className="flex-1 py-12">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {/* Left Column: Benefits Card */}
            <div className="rounded-2xl border border-slate-200 bg-[#123B70] p-5 text-white shadow-xs sm:p-6 md:col-span-1">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#13B8A6]/20 text-[#13B8A6]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-xl font-bold">
                Why get a MADEASI Health ID?
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                A single digital identity for all your medical consultations,
                prescriptions, and hospital visits.
              </p>

              <div className="mt-6 space-y-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <CheckCircle className="h-4 w-4 shrink-0 text-[#13B8A6]" />
                  <span>One identifier recognized across all network hospitals</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle className="h-4 w-4 shrink-0 text-[#13B8A6]" />
                  <span>No more lost paper files, scans, or prescriptions</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle className="h-4 w-4 shrink-0 text-[#13B8A6]" />
                  <span>Instant OPD token allocation from anywhere</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle className="h-4 w-4 shrink-0 text-[#13B8A6]" />
                  <span>Encrypted and consent-driven medical records</span>
                </div>
              </div>

              <div className="mt-8 rounded-xl bg-white/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#13B8A6]">
                  <Sparkles className="h-4 w-4" />
                  <span>Free for All Citizens</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Compliant with National Digital Health specifications.
                </p>
              </div>
            </div>

            {/* Right Column: Registration Form */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8 md:col-span-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#123B70]">
                Register for Lifetime Health ID
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Fill in your details below to generate your unique unified identity.
              </p>

              {error && (
                <div className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
                  {error}
                </div>
              )}

              {registeredId ? (
                <div className="mt-6 rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-6 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <CheckCircle className="h-7 w-7" />
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-emerald-900">
                    Health ID Created Successfully!
                  </h3>
                  <p className="mt-1 text-xs text-emerald-700">
                    Your unique Lifetime Digital Health ID is:
                  </p>
                  <p className="mt-3 font-mono text-xl font-extrabold tracking-wider text-[#123B70]">
                    {registeredId}
                  </p>
                  <p className="mt-2 text-[11px] text-slate-500">
                    (Mockup registration on Day 2 frontend. Save this ID for demo testing!)
                  </p>
                  <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row sm:gap-3">
                    <Link
                      to="/login"
                      className="rounded-xl bg-[#123B70] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0f2e57]"
                    >
                      Proceed to Sign In
                    </Link>
                    <Link
                      to="/dashboard"
                      className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Go to Dashboard
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Full Legal Name
                    </label>
                    <div className="relative mt-1">
                      <input
                        type="text"
                        name="fullName"
                        value={formData.fullName}
                        onChange={handleChange}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                        required
                      />
                      <User className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        Mobile Number (for OTP &amp; Alerts)
                      </label>
                      <div className="relative mt-1">
                        <input
                          type="tel"
                          name="phone"
                          value={formData.phone}
                          onChange={handleChange}
                          placeholder="e.g. 9876543210"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Phone className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        Date of Birth
                      </label>
                      <div className="relative mt-1">
                        <input
                          type="date"
                          name="dob"
                          value={formData.dob}
                          onChange={handleChange}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Calendar className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        Gender
                      </label>
                      <select
                        name="gender"
                        value={formData.gender}
                        onChange={handleChange}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        Blood Group
                      </label>
                      <div className="relative mt-1">
                        <select
                          name="bloodGroup"
                          value={formData.bloodGroup}
                          onChange={handleChange}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                        >
                          <option value="A+">A+</option>
                          <option value="A-">A-</option>
                          <option value="B+">B+</option>
                          <option value="B-">B-</option>
                          <option value="O+">O+</option>
                          <option value="O-">O-</option>
                          <option value="AB+">AB+</option>
                          <option value="AB-">AB-</option>
                        </select>
                        <Heart className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        Create Password
                      </label>
                      <div className="relative mt-1">
                        <input
                          type="password"
                          name="password"
                          value={formData.password}
                          onChange={handleChange}
                          placeholder="Min 6 characters"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Lock className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        Confirm Password
                      </label>
                      <div className="relative mt-1">
                        <input
                          type="password"
                          name="confirmPassword"
                          value={formData.confirmPassword}
                          onChange={handleChange}
                          placeholder="Re-enter password"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Lock className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="mt-2 w-full rounded-xl bg-[#123B70] py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#0f2e57]"
                  >
                    Generate Lifetime Digital Health ID
                  </button>
                </form>
              )}

              <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
                Already registered?{' '}
                <Link
                  to="/login"
                  className="font-bold text-[#1685D4] hover:underline"
                >
                  Sign In to Your Account
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default Register
