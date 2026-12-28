import { lazy, Suspense, useLayoutEffect, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import Profile from './pages/Profile'
import Dashboard from './pages/Dashboard'
const LabDashboard=lazy(()=>import('./account/LabDashboard'))
const Reception=lazy(()=>import('./pages/dashboards/Reception'))
const PatientDashboard=lazy(()=>import('./pages/dashboards/PatientDashboard'))
import Discovery, { HospitalDetails } from './pages/Discovery'
const DoctorVisit=lazy(()=>import('./pages/DoctorVisit'))
const DoctorDashboard=lazy(()=>import('./pages/dashboards/DoctorDashboard'))
const HospitalAdminDashboard=lazy(()=>import('./pages/dashboards/HospitalAdminDashboard'))
import { DoctorAccess, DoctorOnboarding, DoctorRegistration } from './account/DoctorApplications'
import { HospitalRegistration } from './account/HospitalApplications'
const SystemAdminDashboard=lazy(()=>import('./pages/dashboards/SystemAdminDashboard'))
import NotFound from './pages/NotFound'
import { beta } from './beta/config'
import { Banner, DemoRegister, Welcome } from './beta/Welcome'
import { Feedback } from './beta/Feedback'
import { accounts, takeLink } from './account/policy'
import { Recovery } from './account/Recovery'
import { Pending, VerifyEmail, EmailVerified } from './account/Verification'

// Opening a second link on the same route may only change the URL fragment.
// Keep the token in this route's memory and reset all form state when it changes.
function AccountLink({reset = false,doctor=false}) {
  const [link, setLink] = useState({token:'', revision:0})
  useLayoutEffect(() => {
    function readLink() {
      if (!window.location.hash && !window.location.search) return
      const token = takeLink(window.location, window.history)
      setLink(previous => ({token, revision:previous.revision + 1}))
    }
    readLink()
    window.addEventListener('hashchange', readLink)
    return () => window.removeEventListener('hashchange', readLink)
  }, [])
  if(doctor)return <DoctorRegistration key={link.revision} token={link.token}/>
  return reset ? <Recovery key={link.revision} reset token={link.token} /> :
    <VerifyEmail key={link.revision} token={link.token} />
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        {beta && <Banner />}
        <Suspense fallback={<p role="status" className="p-6">Loading MADEASI...</p>}>
        <Routes>
          <Route path="/" element={beta ? <Welcome /> : <Home />} />
          {beta && <Route path="/feedback" element={<ProtectedRoute><Feedback /></ProtectedRoute>} />}
          {accounts && !beta && <Route path="/dashboard/reception" element={
            <ProtectedRoute allowedRoles={['RECEPTIONIST']}><Reception /></ProtectedRoute>
          }/>}
          {accounts && !beta && <Route path="/dashboard/lab" element={
            <ProtectedRoute allowedRoles={['LAB_TECHNICIAN']}><LabDashboard /></ProtectedRoute>
          }/>}
          <Route path="/login" element={<Login />} />
          {accounts && <Route path="/forgot-password" element={<Recovery />} />}
          {accounts && <Route path="/reset-password" element={<AccountLink key="reset" reset />} />}
          {accounts && <Route path="/verification-pending" element={<ProtectedRoute><Pending /></ProtectedRoute>} />}
          {accounts && <Route path="/verify-email" element={<AccountLink key="verify" />} />}
          {accounts && <Route path="/email-verified" element={<ProtectedRoute><EmailVerified /></ProtectedRoute>} />}
          <Route path="/register" element={beta ? <DemoRegister /> : <Register />} />
          {accounts && !beta && <Route path="/register/doctor" element={<AccountLink key="doctor" doctor/>} />}
          {accounts && !beta && <Route path="/register/hospital" element={<HospitalRegistration />} />}
          {accounts && !beta && <Route path="/search/hospitals/:hospitalId" element={
            <ProtectedRoute allowedRoles={['PATIENT']}><HospitalDetails /></ProtectedRoute>
          }/>}
          {accounts && !beta && <Route path="/search/hospitals/:hospitalId/doctors/:doctorId" element={
            <ProtectedRoute allowedRoles={['PATIENT']}><DoctorVisit /></ProtectedRoute>
          }/>}
          {accounts && !beta && <Route path="/search" element={
            <ProtectedRoute allowedRoles={['PATIENT']}><Discovery /></ProtectedRoute>
          }/>}
          <Route element={<ProtectedRoute><DoctorAccess /></ProtectedRoute>}>
            <Route path="/profile" element={<Profile />} />
            <Route path="/dashboard" element={<Dashboard />} />
            {accounts && !beta && <Route path="/doctor/onboarding" element={
              <ProtectedRoute allowedRoles={['DOCTOR']}><DoctorOnboarding /></ProtectedRoute>
            }/>}
            <Route path="/dashboard/doctor" element={
              <ProtectedRoute allowedRoles={['DOCTOR', 'LAB_STAFF']}><DoctorDashboard /></ProtectedRoute>
            }/>
          </Route>
          <Route
            path="/dashboard/patient"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <PatientDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/hospital"
            element={
              <ProtectedRoute allowedRoles={['HOSPITAL_ADMIN']}>
                <HospitalAdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/admin"
            element={
              <ProtectedRoute allowedRoles={['SYSTEM_ADMIN']}>
                <SystemAdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
