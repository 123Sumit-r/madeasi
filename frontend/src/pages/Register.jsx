import { beta } from '../beta/config'
import PasswordInput from '../account/PasswordInput'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck,
  User,
  Phone,
  Mail,
  Calendar,
  Lock,
  Heart,
  CheckCircle,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { useAuth } from '../context/useAuth'
import { createPatientProfile } from '../services/authService'
import { accounts, minimum, passwordIssue } from '../account/policy'
import { getDashboardPathForRole } from '../utils/authRoutes'

function generateHealthIdCandidate() {
  const year = new Date().getFullYear()
  const randA = String(Math.floor(1000 + Math.random() * 9000))
  const randB = String(Math.floor(1000 + Math.random() * 9000))
  return `MID-${year}-${randA}-${randB}`
}

function Register() {
  const [formData, setFormData] = useState({
    role: 'PATIENT',
    email: '',
    phone: '',
    fullName: '',
    dob: '',
    gender: 'MALE',
    bloodGroup: 'UNKNOWN',
    password: '',
    confirmPassword: '',
  })

  const [registeredResult, setRegisteredResult] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { register } = useAuth()

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    const issue = passwordIssue(formData.password,formData.confirmPassword)
    if (issue) {
      setError(issue)
      return
    }
    if (formData.role === 'PATIENT' && (!formData.fullName.trim() || !formData.dob)) {
      setError('Full legal name and date of birth are required to issue a Patient Health ID.')
      return
    }

    setSubmitting(true)
    try {
      const patient = {
        madeasiHealthId: generateHealthIdCandidate(),
        fullName: formData.fullName.trim(),
        dateOfBirth: formData.dob,
        gender: formData.gender,
        bloodGroup: formData.bloodGroup,
      }
      const authResponse = await register({
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        password: formData.password,
        role: formData.role,
        patient: accounts ? patient : undefined,
      })
      // With verification enabled the server saves both records before issuing a session.
      const patientProfile = accounts ? patient : await createPatientProfile(
        { ...patient, userId: authResponse.user.id }, authResponse.accessToken
      )
      setFormData(previous => ({ ...previous, password: '', confirmPassword: '' }))
      setRegisteredResult({
        user: authResponse.user,
        patientProfile,
        dashboardPath: accounts ? '/verification-pending' : getDashboardPathForRole(authResponse.user?.role),
      })
    } catch (err) {
      if (err?.validationErrors) {
        const firstFieldError = Object.values(err.validationErrors)[0]
        setError(firstFieldError || err.message)
      } else {
        setError(err?.message || 'Registration failed. Please verify your details.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
      <Navbar />

      <main className="flex-1 py-12">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-[#123B70] p-5 text-white shadow-xs sm:p-6 md:col-span-1">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#13B8A6]/20 text-[#13B8A6]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-xl font-bold">
                Why get a MADEASI Identity?
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                A single secure identity backed by PostgreSQL and JWT for consultations,
                consents, diagnostics, and hospital workflows.
              </p>

              <div className="mt-6 space-y-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <CheckCircle className="h-4 w-4 shrink-0 text-[#13B8A6]" />
                  <span>One identifier recognized across network hospitals</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle className="h-4 w-4 shrink-0 text-[#13B8A6]" />
                  <span>Consent-driven cross-hospital clinical history</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle className="h-4 w-4 shrink-0 text-[#13B8A6]" />
                  <span>BCrypt-secured credentials &amp; role-based portal access</span>
                </div>
              </div>

              <div className="mt-8 rounded-xl bg-white/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#13B8A6]">
                  <Sparkles className="h-4 w-4" />
                  <span>Connected to Live Backend API</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Registers directly via /api/v1/auth/register.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8 md:col-span-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#123B70]">
                Create Your MADEASI Account
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Patients can register here. {accounts && !beta && <Link to="/register/doctor" className="ml-1 font-bold text-teal-800 underline">Register as Doctor</Link>}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              {registeredResult ? (
                <div className="mt-6 rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-6 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <CheckCircle className="h-7 w-7" />
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-emerald-900">
                    Registration Completed
                  </h3>
                  <p className="mt-1 text-xs text-emerald-800">
                    Signed in as <strong>{registeredResult.user?.email}</strong> (
                    {registeredResult.user?.role})
                  </p>
                  {accounts && <p className="mt-3 text-sm text-emerald-900">
                    Check your inbox and verify your email to view your records and book appointments.
                  </p>}
                  {registeredResult.patientProfile && (
                    <>
                      <p className="mt-3 text-xs text-emerald-700">
                        Issued Lifetime Digital Health ID:
                      </p>
                      <p className="mt-1 font-mono text-xl font-extrabold tracking-wider text-[#123B70]">
                        {registeredResult.patientProfile.madeasiHealthId}
                      </p>
                    </>
                  )}
                  <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row sm:gap-3">
                    <Link
                      to={registeredResult.dashboardPath}
                      className="rounded-xl bg-[#123B70] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0f2e57]"
                    >
                      {accounts ? 'Continue to verification' : 'Open My Dashboard'}
                    </Link>
                    <Link
                      to="/profile"
                      className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      View Account Profile
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-role" className="block text-xs font-bold text-slate-700">
                        Account Role
                      </label>
                      <select
                        id="reg-role"
                        disabled
                        name="role"
                        value={formData.role}
                        onChange={handleChange}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                      >
                        <option value="PATIENT">Patient (Health ID)</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="reg-email" className="block text-xs font-bold text-slate-700">
                        Email Address
                      </label>
                      <div className="relative mt-1">
                        <input
                          id="reg-email"
                          type="email"
                          name="email"
                          value={formData.email}
                          onChange={handleChange}
                          placeholder="name@example.com"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Mail className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-phone" className="block text-xs font-bold text-slate-700">
                        Mobile Number
                      </label>
                      <div className="relative mt-1">
                        <input
                          id="reg-phone"
                          type="tel"
                          name="phone"
                          value={formData.phone}
                          onChange={handleChange}
                          placeholder="e.g. +919876543210"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Phone className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>

                    {formData.role === 'PATIENT' && (
                      <div>
                        <label htmlFor="reg-name" className="block text-xs font-bold text-slate-700">
                          Full Legal Name
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="reg-name"
                            type="text"
                            name="fullName"
                            value={formData.fullName}
                            onChange={handleChange}
                            placeholder="e.g. Aarav Mehta"
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                            required
                          />
                          <User className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                        </div>
                      </div>
                    )}
                  </div>

                  {formData.role === 'PATIENT' && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label htmlFor="reg-dob" className="block text-xs font-bold text-slate-700">
                          Date of Birth
                        </label>
                        <div className="relative mt-1">
                          <input
                            id="reg-dob"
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

                      <div>
                        <label
                          htmlFor="reg-gender"
                          className="block text-xs font-bold text-slate-700"
                        >
                          Gender
                        </label>
                        <select
                          id="reg-gender"
                          name="gender"
                          value={formData.gender}
                          onChange={handleChange}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                        >
                          <option value="MALE">Male</option>
                          <option value="FEMALE">Female</option>
                          <option value="OTHER">Other</option>
                          <option value="PREFER_NOT_TO_SAY">Prefer Not to Say</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-blood"
                          className="block text-xs font-bold text-slate-700"
                        >
                          Blood Group (optional)
                        </label>
                        <div className="relative mt-1">
                          <select
                            id="reg-blood"
                            name="bloodGroup"
                            value={formData.bloodGroup}
                            onChange={handleChange}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          >
                            <option value="UNKNOWN">Unknown or prefer not to say</option>
                            <option value="A_POSITIVE">A+</option>
                            <option value="A_NEGATIVE">A-</option>
                            <option value="B_POSITIVE">B+</option>
                            <option value="B_NEGATIVE">B-</option>
                            <option value="O_POSITIVE">O+</option>
                            <option value="O_NEGATIVE">O-</option>
                            <option value="AB_POSITIVE">AB+</option>
                            <option value="AB_NEGATIVE">AB-</option>
                          </select>
                          <Heart className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-pw" className="block text-xs font-bold text-slate-700">
                        Password ({minimum}+ characters, up to 72 UTF-8 bytes)
                      </label>
                      <div className="relative mt-1">
                        <PasswordInput
                          id="reg-pw"
                          label="password"
                          name="password"
                          value={formData.password}
                          onChange={handleChange}
                          placeholder={`At least ${minimum} characters`}
                          minLength={minimum}
                          autoComplete="new-password"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Lock className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reg-pw-confirm"
                        className="block text-xs font-bold text-slate-700"
                      >
                        Confirm Password
                      </label>
                      <div className="relative mt-1">
                        <PasswordInput
                          id="reg-pw-confirm"
                          label="confirm password"
                          name="confirmPassword"
                          value={formData.confirmPassword}
                          onChange={handleChange}
                          placeholder="Re-enter password"
                          minLength={minimum}
                          autoComplete="new-password"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:border-[#1685D4] focus:ring-2 focus:ring-[#1685D4]/20 focus:outline-none"
                          required
                        />
                        <Lock className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#123B70] py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#0f2e57] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating Account...
                      </>
                    ) : (
                      'Register MADEASI Account'
                    )}
                  </button>
                </form>
              )}

              <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
                Already registered?{' '}
                <Link to="/login" className="font-bold text-[#1685D4] hover:underline">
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
