import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { getDashboardPathForRole } from '../utils/authRoutes'

function Dashboard() {
  const { user } = useAuth()
  return <Navigate to={getDashboardPathForRole(user?.role)} replace />
}

export default Dashboard
