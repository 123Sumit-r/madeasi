import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import Profile from './pages/Profile'
import Dashboard from './pages/Dashboard'
import PatientDashboard from './pages/dashboards/PatientDashboard'
import DoctorDashboard from './pages/dashboards/DoctorDashboard'
import HospitalAdminDashboard from './pages/dashboards/HospitalAdminDashboard'
import SystemAdminDashboard from './pages/dashboards/SystemAdminDashboard'
import NotFound from './pages/NotFound'
import { beta } from './beta/config'
import { Banner, DemoRegister, Welcome } from './beta/Welcome'
import { Feedback } from './beta/Feedback'

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        {beta && <Banner />}
        <Routes>
          <Route path="/" element={beta ? <Welcome /> : <Home />} />
          {beta && <Route path="/feedback" element={<ProtectedRoute><Feedback /></ProtectedRoute>} />}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={beta ? <DemoRegister /> : <Register />} />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <PatientDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/doctor"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR', 'LAB_STAFF']}>
                <DoctorDashboard />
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
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
