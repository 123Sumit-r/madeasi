import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, X, ShieldCheck, Activity, LogIn, UserPlus } from 'lucide-react'

function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen((prev) => !prev)
  }

  const closeMobileMenu = () => {
    setIsMobileMenuOpen(false)
  }

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-[#FFFFFF]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand / Logo */}
        <Link
          to="/"
          onClick={closeMobileMenu}
          className="flex items-center gap-3 transition-opacity hover:opacity-90"
        >
          <img
            src="/favicon.svg"
            alt="MADEASI Logo"
            className="h-10 w-10 rounded-xl shadow-sm"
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
            <span className="text-[11px] font-medium text-slate-500">
              Unified Digital Healthcare Platform
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden items-center gap-7 md:flex">
          <Link
            to="/"
            className="text-sm font-semibold text-slate-700 transition hover:text-[#1685D4]"
          >
            Home
          </Link>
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
          <Link
            to="/dashboard"
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 transition hover:text-[#1685D4]"
          >
            <Activity className="h-4 w-4 text-[#1685D4]" />
            OPD Queue
          </Link>
        </nav>

        {/* Desktop Action Buttons */}
        <div className="hidden items-center gap-3 md:flex">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#123B70] shadow-xs transition hover:border-[#123B70] hover:bg-slate-50"
          >
            <LogIn className="h-3.5 w-3.5 text-[#1685D4]" />
            Sign In
          </Link>
          <Link
            to="/register"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#123B70] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0f2e57]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#13B8A6]" />
            Register Health ID
          </Link>
        </div>

        {/* Mobile Hamburger Toggle */}
        <div className="flex md:hidden">
          <button
            type="button"
            onClick={toggleMobileMenu}
            aria-label="Toggle Navigation Menu"
            className="inline-flex items-center justify-center rounded-lg p-2 text-slate-700 hover:bg-slate-100 focus:outline-none"
          >
            {isMobileMenuOpen ? (
              <X className="h-6 w-6 text-[#123B70]" />
            ) : (
              <Menu className="h-6 w-6 text-[#123B70]" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {isMobileMenuOpen && (
        <div className="border-b border-slate-200 bg-white px-4 pt-3 pb-6 shadow-lg md:hidden">
          <div className="flex flex-col gap-3">
            <Link
              to="/"
              onClick={closeMobileMenu}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1685D4]"
            >
              Home
            </Link>
            <a
              href="/#services"
              onClick={closeMobileMenu}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1685D4]"
            >
              Services
            </a>
            <a
              href="/#features"
              onClick={closeMobileMenu}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1685D4]"
            >
              Features
            </a>
            <Link
              to="/dashboard"
              onClick={closeMobileMenu}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1685D4]"
            >
              <Activity className="h-4 w-4 text-[#1685D4]" />
              Live OPD Queue
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
              <Link
                to="/login"
                onClick={closeMobileMenu}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#123B70] hover:bg-slate-50"
              >
                <LogIn className="h-4 w-4 text-[#1685D4]" />
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={closeMobileMenu}
                className="flex items-center justify-center gap-2 rounded-lg bg-[#123B70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0f2e57]"
              >
                <UserPlus className="h-4 w-4 text-[#13B8A6]" />
                Register Health ID
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
