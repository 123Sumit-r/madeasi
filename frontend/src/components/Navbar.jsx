import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { observeLive, liveSnapshot } from '../services/live'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Bell,
  Radio,
  WifiOff,
  Menu,
  X,
  ChevronDown,
  Hospital,
  Stethoscope,
  ShieldCheck,
  Activity,
  LogIn,
  UserPlus,
  LogOut,
  User as UserIcon,
} from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { accounts } from '../account/policy'
import { beta } from '../beta/config'
import { getDashboardPathForRole, getRoleLabel } from '../utils/authRoutes'

function useDismissMenu(container, open, setOpen) {
  useEffect(() => {
    if (!open) return
    const dismiss = (event) => {
      if (!container.current?.contains(event.target)) setOpen(false)
    }
    const breakpoint = window.matchMedia('(min-width: 64rem)')
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    breakpoint.addEventListener('change', close)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      breakpoint.removeEventListener('change', close)
    }
  }, [container, open, setOpen])
}

function JoinMenu({ mobile = false, onSelect }) {
  const id = useId()
  const menu = useRef(null)
  const trigger = useRef(null)
  const [open, setOpen] = useState(false)
  useDismissMenu(menu, open, setOpen)

  const handleKey = (event) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation()
      setOpen(false)
      trigger.current.focus()
      return
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const links = [...menu.current.querySelectorAll('a')]
    const index = links.indexOf(event.target)
    const next = event.key === 'ArrowDown' ? links[(index + 1) % links.length] : links.at(Math.max(index, 0) - 1)
    setOpen(true)
    requestAnimationFrame(() => next.focus())
  }

  const select = () => {
    setOpen(false)
    onSelect?.()
  }
  const item = 'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-[#123B70] transition hover:bg-slate-50 focus-visible:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-600'

  return (
    <div className="relative" ref={menu} onKeyDown={handleKey}>
      <button
        ref={trigger}
        type="button"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 rounded-lg font-semibold text-[#123B70] transition hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-600 aria-expanded:bg-teal-50 aria-expanded:text-teal-800 ${
          mobile ? 'min-h-11 w-full justify-between px-3.5 text-sm' : 'px-2.5 py-2 text-xs'
        }`}
      >
        Join MADEASI
        <ChevronDown aria-hidden="true" className={`size-4 text-teal-700 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div
        id={id}
        hidden={!open}
        className={mobile ? 'mt-1 space-y-1 pl-2' : 'absolute left-0 top-full mt-2 w-64 space-y-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/10'}
      >
        <Link to="/register/doctor" onClick={select} className={item}>
          <span className="rounded-lg bg-blue-50 p-2 text-[#1685D4]"><Stethoscope aria-hidden="true" size={18} /></span>
          Register as Doctor
        </Link>
        <Link to="/register/hospital" onClick={select} className={item}>
          <span className="rounded-lg bg-teal-50 p-2 text-teal-700"><Hospital aria-hidden="true" size={18} /></span>
          Register Your Hospital
        </Link>
      </div>
    </div>
  )
}

function PatientNav({ name, unread, live, openNotifications, signOut }) {
  const [open,setOpen]=useState(false)
  const menu=useRef(null)
  const trigger=useRef(null)
  useDismissMenu(menu,open,setOpen)
  const control='inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2 font-bold hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-700'
  const connected=live==='Live Updates Connected'
  const StatusIcon=connected?Radio:WifiOff
  return <header className="sticky top-0 z-50 border-b border-slate-200 bg-white text-sm text-[#123B70]">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 px-4 py-1 sm:px-6 md:gap-x-4 md:py-2 lg:px-8">
      <Link to="/" className="mr-auto inline-flex min-h-11 items-center gap-2 text-lg font-extrabold tracking-tight md:mr-3">
        <img src="/favicon.svg" alt="" className="size-9 rounded-xl"/>MADEASI
      </Link>
      <div className="order-last w-full border-t border-slate-100 md:hidden"/>
      <nav aria-label="Main" className="order-last flex items-center gap-1 max-sm:text-xs md:order-none md:mr-auto">
        <Link to="/" className={control}>Home</Link>
        <NavLink to="/dashboard/patient" className={control+' text-teal-800'}>Patient Portal</NavLink>
      </nav>
      <span role="status" className={'order-last ml-auto flex max-w-28 items-center gap-1 text-xs font-bold md:order-none md:ml-0 md:max-w-none '+(connected?'text-teal-800':'text-amber-900')}>
        <StatusIcon aria-hidden="true" size={16}/>{live}
      </span>
      <a href="#my-alerts" onClick={openNotifications} className={control+' relative'}
        aria-label={'Notifications, '+unread+' unread'}>
        <Bell aria-hidden="true" size={22}/>
        {unread>0 && <span className="absolute right-0 top-0 min-w-5 rounded-full bg-teal-700 px-1 text-center text-xs leading-5 text-white">
          {unread>99?'99+':unread}
        </span>}
      </a>
      <div className="relative" ref={menu} onKeyDown={event=>{
        if (event.key==='Escape' && open) {
          setOpen(false)
          trigger.current.focus()
        }
      }}>
        <button type="button" aria-expanded={open} aria-controls="patient-profile-options" aria-label="Profile"
          className={control+' bg-teal-50'} ref={trigger} onClick={()=>setOpen(!open)}>
          <UserIcon size={19}/><span className="hidden sm:inline">Profile</span><ChevronDown size={15}/>
        </button>
        <div id="patient-profile-options" hidden={!open} className="absolute top-full right-0 mt-2 w-60 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
          <p className="mb-1 border-b border-slate-200 px-2 py-3 font-bold wrap-anywhere">{name}</p>
          <Link className={control+' w-full justify-start'} to="/profile"><UserIcon size={17}/>Manage Profile</Link>
          <button className={control+' w-full justify-start text-red-800'} onClick={signOut}><LogOut size={17}/>Sign Out</button>
        </div>
      </div>
    </div>
  </header>
}

function Navbar({ patientDashboard }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const header = useRef(null)
  const mobileToggle = useRef(null)
  const { isAuthenticated, user, logout, liveEnabled } = useAuth()
  const online = useSyncExternalStore(observeLive, liveSnapshot)
  const navigate = useNavigate()

  useDismissMenu(header, isMobileMenuOpen, setIsMobileMenuOpen)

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

  if (patientDashboard && user?.role==='PATIENT') return <PatientNav {...patientDashboard} signOut={handleLogout}/>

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
    <header ref={header} className="sticky top-0 z-50 border-b border-slate-200 bg-[#FFFFFF]/95 backdrop-blur-md"
      onKeyDown={(event) => {
        if (isMobileMenuOpen && event.key === 'Escape') {
          closeMobileMenu()
          mobileToggle.current.focus()
        }
      }}>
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

        <nav className="hidden items-center lg:flex lg:gap-4 xl:gap-7">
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

        <div className="hidden items-center gap-2 lg:flex xl:gap-3">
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
              {accounts && !beta && <JoinMenu />}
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
            ref={mobileToggle}
            type="button"
            onClick={toggleMobileMenu}
            aria-label="Toggle Navigation Menu"
            aria-expanded={isMobileMenuOpen}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600"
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
        <nav className="absolute inset-x-0 top-full max-h-[calc(100dvh-5rem)] overflow-y-auto border-y border-slate-200 bg-white px-4 pt-2 pb-4 shadow-lg lg:hidden">
          <div className="flex flex-col gap-1">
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

            <div className="mt-1 flex flex-col gap-2 border-t border-slate-100 pt-2">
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
                  {accounts && !beta && <JoinMenu mobile onSelect={closeMobileMenu} />}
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
        </nav>
      )}
    </header>
  )
}

export default Navbar
