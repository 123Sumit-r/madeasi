import { Link, Navigate, useLocation } from 'react-router-dom'
import { ShieldAlert, Loader2 } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { pendingAccess } from '../account/policy'
import { getDashboardPathForRole } from '../utils/authRoutes'

function ProtectedRoute({ children, allowedRoles = null }) {
  const { isAuthenticated, loading, user } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-[#123B70]">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <Loader2 className="h-5 w-5 animate-spin text-[#1685D4]" />
          <span className="text-sm font-semibold">Verifying secure session...</span>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (pendingAccess(user,location.pathname)) return <Navigate replace to="/verification-pending" />
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-[#123B70]">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold">Access Restricted (403)</h1>
          <p className="mt-2 text-xs text-slate-600">
            Your signed-in role (<strong>{user?.role}</strong>) is not authorized for this portal.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to={getDashboardPathForRole(user?.role)}
              className="rounded-xl bg-[#123B70] px-4 py-2 text-xs font-bold text-white hover:bg-[#0f2e57]"
            >
              Go to My Dashboard
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return children
}

export default ProtectedRoute
