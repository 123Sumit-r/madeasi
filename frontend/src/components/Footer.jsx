import { Link } from 'react-router-dom'
import { beta } from '../beta/config'
import { ShieldCheck, HeartPulse, PhoneCall, Mail, MapPin } from 'lucide-react'

function Footer() {
  if (beta) return (
    <footer className="border-t border-slate-200 bg-white p-6 text-center text-sm leading-6 text-slate-600">
      <Link to="/" className="font-bold text-[#123b70]">Testing guide</Link>
      <Link to="/feedback" className="ml-5 font-bold text-teal-700">Give Feedback</Link>
      <p className="mt-2">Academic simulation only. No diagnosis or real care. In an emergency, contact local emergency services immediately.</p>
    </footer>
  )
  return (
    <footer className="border-t border-slate-200 bg-[#FFFFFF] text-slate-700">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-5">
          {/* Column 1: Brand & Bio (2 cols wide on lg) */}
          <div className="lg:col-span-2">
            <Link to="/" className="flex items-center gap-3">
              <img
                src="/favicon.svg"
                alt="MADEASI Logo"
                className="h-9 w-9 rounded-xl shadow-xs"
              />
              <div>
                <span className="text-lg font-bold tracking-tight text-[#123B70]">
                  MADEASI
                </span>
                <span className="ml-2 rounded-full bg-[#13B8A6]/15 px-2 py-0.5 text-[10px] font-semibold text-[#13B8A6]">
                  Ma-Day-Ah-See
                </span>
              </div>
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600">
              <strong>MADEASI – Unified Digital Healthcare Platform</strong>. One
              Identity. Every Health Journey. Bridging multi-hospital outpatient
              queues and patient records under a single Lifetime Digital Health
              ID.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-4 w-4 text-[#13B8A6]" />
              <span>Aligned with ABDM &amp; Digital Health Standards</span>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#123B70]">
              Quick Links
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/" className="text-slate-600 transition hover:text-[#1685D4]">
                  Home
                </Link>
              </li>
              <li>
                <Link
                  to="/dashboard"
                  className="text-slate-600 transition hover:text-[#1685D4]"
                >
                  Live OPD Queue
                </Link>
              </li>
              <li>
                <Link
                  to="/login"
                  className="text-slate-600 transition hover:text-[#1685D4]"
                >
                  Patient Sign In
                </Link>
              </li>
              <li>
                <Link
                  to="/register"
                  className="text-slate-600 transition hover:text-[#1685D4]"
                >
                  Register Health ID
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Platform Services */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#123B70]">
              Platform Services
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>Lifetime Digital Health ID</li>
              <li>Smart Hospital OPD Tokens</li>
              <li>AI Symptom Triage Guidance</li>
              <li>Inter-Hospital EHR Exchange</li>
              <li>Emergency Bed Availability</li>
            </ul>
          </div>

          {/* Column 4: Emergency & Support */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#123B70]">
              Emergency &amp; Support
            </h4>
            <div className="mt-4 space-y-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-red-600" />
                <span>
                  National Emergency: <strong>112</strong> / Ambulance: <strong>108</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-[#1685D4]" />
                <span>24/7 Helpline: 1800-MADEASI</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#13B8A6]" />
                <span>support@madeasi.health</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-slate-500" />
                <span>Connected Multi-Specialty Network</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 flex flex-col items-center justify-between border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>
            &copy; 2026 MADEASI. All rights reserved. Academic Capstone Project.
          </p>
          <p className="mt-2 text-center sm:mt-0">
            One Identity. Every Health Journey.
          </p>
        </div>
      </div>
    </footer>
  )
}

export default Footer
