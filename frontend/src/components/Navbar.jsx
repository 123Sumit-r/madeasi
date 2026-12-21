import { useState, useSyncExternalStore } from 'react'
import { observeLive, liveSnapshot } from '../services/live'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Menu,
  X,
  ShieldCheck,
  Activity,
  LogIn,
  UserPlus,
  LogOut,
  User as UserIcon,
} from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { beta } from '../beta/config'
import { getDashboardPathForRole, getRoleLabel } from '../utils/authRoutes'

function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const { isAuthenticated, user, logout, liveEnabled } = useAuth()
  const online = useSyncExternalStore(observeLive, liveSnapshot)
  const navigate = useNavigate()

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen((prev) => !prev)
  }

  const closeMobileMenu = () => {
    setIsMobileMenuOpen(false)
  }

  const handleLogout = () => {
    closeMobileMenu()
    logout()
    navigate('/login')
  }

  const dashboardPath = isAuthenticated ? getDashboardPathForRole(user?.role) : '/dashboard'

  const desktopNavLinkClass = ({ isActive }) =>
    `text-sm font-semibold transition pb-1 ${
      isActive
        ? 'text-[#1685D4] border-b-2 border-[#1685D4]'
        : 'text-slate-700 hover:text-[#1685D4]'
    }`

  const mobileNavLinkClass = ({ isActive }) =>
    `rounded-lg px-3.5 py-3 text-sm font-semibold transition flex items-center gap-2.5 min-h-[44px] ${
      isActive
        ? 'bg-blue-50 text-[#1685D4] font-bold'
        : 'text-slate-700 hover:bg-slate-50 hover:text-[#1685D4]'
    }`

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-[#FFFFFF]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          to="/"
          onClick={closeMobileMenu}
          className="flex items-center gap-3 transition-opacity hover:opacity-90"
        >
          <img
            src="/favicon.svg"
            alt="MADEASI Logo"
            className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
          />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold tracking-tight text-[#123B70]">
                MADEASI
              </span>
              <span className="rounded-full bg-[#13B8A6]/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#13B8A6]">
                Ma-Day-Ah-See
              </span>
            </div>
            {liveEnabled ? <span role="status" className={'text-[11px] font-semibold ' + (online ? 'text-teal-700' : 'text-amber-800')}>
              {online ? '● Live updates' : 'Updates every 20s · reconnecting'}
            </span> : <span className="hidden text-[11px] font-medium text-slate-500 sm:inline-block">
              Unified Digital Healthcare Platform
            </span>}
          </div>
        </Link>

        <nav className="hidden items-center gap-6 lg:flex lg:gap-7">
          <NavLink to="/" end className={desktopNavLinkClass}>
            Home
          </NavLink>
          <NavLink to={dashboardPath} className={desktopNavLinkClass}>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-[#1685D4]" />
              {isAuthenticated ? `${getRoleLabel(user?.role)} Portal` : 'Dashboard'}
            </span>
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/profile" className={desktopNavLinkClass}>
              <span className="inline-flex items-center gap-1.5">
                <UserIcon className="h-4 w-4 text-[#13B8A6]" />
                Profile
              </span>
            </NavLink>
          )}
          {beta ? <NavLink to="/feedback" className={desktopNavLinkClass}>Give Feedback</NavLink> : <>
          <a
            href="/#services"
            className="text-sm font-semibold text-slate-700 transition hover:text-[#1685D4]"
          >
            Services
          </a>
          <a
            href="/#features"
            className="text-sm font-semibold text-slate-700 transition hover:text-[#1685D4]"
          >
            Features
          </a>
          </>}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {isAuthenticated ? (
            <>
              <span className="max-w-xs wrap-anywhere rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#123B70]">
                {user?.email} &bull; {user?.role}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold shadow-xs transition ${
                    isActive
                      ? 'border-[#123B70] bg-slate-100 text-[#123B70]'
                      : 'border-slate-300 bg-white text-[#123B70] hover:border-[#123B70] hover:bg-slate-50'
                  }`
                }
              >
                <LogIn className="h-3.5 w-3.5 text-[#1685D4]" />
                Sign In
              </NavLink>
              <NavLink
                to="/register"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs transition ${
                    isActive
                      ? 'bg-[#0f2e57] ring-2 ring-[#13B8A6]'
                      : 'bg-[#123B70] hover:bg-[#0f2e57]'
                  }`
                }
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#13B8A6]" />
                {beta ? 'Demo patient' : 'Register Health ID'}
              </NavLink>
            </>
          )}
        </div>

        <div className="flex lg:hidden">
          <button
            type="button"
            onClick={toggleMobileMenu}
            aria-label="Toggle Navigation Menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 text-slate-700 hover:bg-slate-100 focus:outline-none"
          >
            {isMobileMenuOpen ? (
              <X className="h-6 w-6 text-[#123B70]" />
            ) : (
              <Menu className="h-6 w-6 text-[#123B70]" />
            )}
          </button>
        </div>
      </div>

      {isMobileMenuOpen && (
        <div className="border-b border-slate-200 bg-white px-4 pt-3 pb-6 shadow-lg lg:hidden">
          <div className="flex flex-col gap-1.5">
            <NavLink to="/" end onClick={closeMobileMenu} className={mobileNavLinkClass}>
              Home
            </NavLink>
            <NavLink
              to={dashboardPath}
              onClick={closeMobileMenu}
              className={mobileNavLinkClass}
            >
              <Activity className="h-4 w-4 text-[#1685D4]" />
              {isAuthenticated ? `${getRoleLabel(user?.role)} Portal` : 'Dashboard'}
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/profile" onClick={closeMobileMenu} className={mobileNavLinkClass}>
                <UserIcon className="h-4 w-4 text-[#13B8A6]" />
                Profile
              </NavLink>
            )}
            {beta ? <NavLink to="/feedback" onClick={closeMobileMenu} className={mobileNavLinkClass}>Give Feedback</NavLink> : <>
            <a
              href="/#services"
              onClick={closeMobileMenu}
              className="flex min-h-[44px] items-center rounded-lg px-3.5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1685D4]"
            >
              Services
            </a>
            <a
              href="/#features"
              onClick={closeMobileMenu}
              className="flex min-h-[44px] items-center rounded-lg px-3.5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1685D4]"
            >
              Features
            </a>
            </>}

            <div className="mt-3 flex flex-col gap-2.5 border-t border-slate-100 pt-3">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold wrap-anywhere text-red-700"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out ({user?.email})
                </button>
              ) : (
                <>
                  <NavLink
                    to="/login"
                    onClick={closeMobileMenu}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#123B70] hover:bg-slate-50"
                  >
                    <LogIn className="h-4 w-4 text-[#1685D4]" />
                    Sign In
                  </NavLink>
                  <NavLink
                    to="/register"
                    onClick={closeMobileMenu}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#123B70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0f2e57]"
                  >
                    <UserPlus className="h-4 w-4 text-[#13B8A6]" />
                  {beta ? 'Demo patient' : 'Register Health ID'}
                  </NavLink>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
