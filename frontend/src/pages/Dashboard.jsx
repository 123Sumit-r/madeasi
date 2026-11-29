import { useState } from 'react'
import {
  FileText,
  Hospital,
  ShieldCheck,
  Calendar,
  Download,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

function Dashboard() {
  const [servingToken, setServingToken] = useState(39)

  const patientToken = 42
  const patientsAhead = patientToken - servingToken

  const records = [
    {
      id: 'REC-1082',
      date: '28 Nov 2026',
      hospital: 'Apex City Hospital',
      doctor: 'Dr. Ramesh Sharma',
      specialty: 'Cardiology',
      type: 'OPD Consultation',
      status: 'Prescribed',
    },
    {
      id: 'REC-1045',
      date: '15 Oct 2026',
      hospital: 'Metro Multi-Specialty Hospital',
      doctor: 'Dr. Priya Mehta',
      specialty: 'Dermatology',
      type: 'Skin Biopsy & Lab',
      status: 'Completed',
    },
    {
      id: 'REC-0981',
      date: '02 Aug 2026',
      hospital: 'Sanjivani Health Institute',
      doctor: 'Dr. A. Verma',
      specialty: 'General Medicine',
      type: 'Viral Fever Follow-up',
      status: 'Archived',
    },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
      <Navbar />

      <main className="flex-1 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Top Patient Profile Header */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#123B70] text-xl font-bold text-white shadow-xs">
                RS
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold text-[#123B70]">
                    Rahul Sharma
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Verified Active
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  Lifetime Digital Health ID:{' '}
                  <span className="font-mono font-bold text-[#1685D4]">
                    MID-2026-9842-1024
                  </span>{' '}
                  &bull; Blood Group: <span className="font-bold">O+</span>
                </p>
              </div>
            </div>

            <div className="flex w-full items-center sm:w-auto">
              <button
                type="button"
                onClick={() =>
                  alert('Health ID Card download mockup (Day 2 frontend preview).')
                }
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 sm:w-auto"
              >
                <Download className="h-4 w-4 text-[#1685D4]" />
                Download Health ID Card
              </button>
            </div>
          </div>

          {/* Quick Stats Grid */}
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Stat 1: Live OPD Token */}
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/50 to-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#1685D4]">
                  Active OPD Token
                </span>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#1685D4] opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#1685D4]" />
                </span>
              </div>
              <p className="mt-3 text-4xl font-black text-[#123B70]">#{patientToken}</p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Dr. R. Sharma &bull; Cardiology
              </p>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                <span>Serving Now: <strong>#{servingToken}</strong></span>
                <span className="font-semibold text-[#1685D4]">
                  {patientsAhead > 0 ? `${patientsAhead} ahead` : 'Your turn!'}
                </span>
              </div>
            </div>

            {/* Stat 2: Medical Records */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Linked Records
                </span>
                <FileText className="h-5 w-5 text-[#13B8A6]" />
              </div>
              <p className="mt-3 text-4xl font-black text-[#123B70]">8</p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Across 3 Network Hospitals
              </p>
              <p className="mt-4 text-xs font-semibold text-emerald-600">
                100% Synced &bull; Safe
              </p>
            </div>

            {/* Stat 3: Next Visit */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Next Appointment
                </span>
                <Calendar className="h-5 w-5 text-[#123B70]" />
              </div>
              <p className="mt-3 text-xl font-black text-[#123B70]">Tomorrow</p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                10:30 AM &bull; Room 204
              </p>
              <p className="mt-4 text-xs text-slate-500">Apex City Hospital</p>
            </div>

            {/* Stat 4: Network Beds */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Network ICU Beds
                </span>
                <Hospital className="h-5 w-5 text-red-500" />
              </div>
              <p className="mt-3 text-4xl font-black text-[#123B70]">32</p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Vacant in City Network
              </p>
              <p className="mt-4 text-xs font-semibold text-[#1685D4]">
                Live Emergency Feed
              </p>
            </div>
          </div>

          {/* Live Queue Monitor Widget */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-[#123B70]">
                  Live OPD Queue Monitor
                </h2>
                <p className="text-xs text-slate-500">
                  Apex City Hospital &bull; Department of Cardiology &bull; OPD Counter 3
                </p>
              </div>
              <div className="flex w-full items-center sm:w-auto">
                <button
                  type="button"
                  onClick={() => setServingToken((prev) => Math.min(prev + 1, patientToken))}
                  className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 sm:w-auto"
                >
                  Simulate Queue Advance (+1)
                </button>
              </div>
            </div>

            {/* Queue Progress Bar */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Serving Token: #{servingToken}</span>
                <span>Your Token: #{patientToken}</span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-gradient-to-r from-[#123B70] via-[#1685D4] to-[#13B8A6] transition-all duration-500"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(10, ((servingToken - 30) / (patientToken - 30)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Estimated wait time:{' '}
                <strong className="text-[#123B70]">
                  {patientsAhead * 5} minutes
                </strong>{' '}
                (~5 mins per patient).
              </p>
            </div>
          </div>

          {/* Unified Medical Records Table */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#123B70]">
                  Recent Inter-Hospital Medical Records
                </h3>
                <p className="text-xs text-slate-500">
                  Synchronized automatically under Health ID MID-2026-9842-1024
                </p>
              </div>
              <span className="rounded-full bg-[#13B8A6]/10 px-3 py-1 text-xs font-semibold text-[#13B8A6]">
                3 Hospitals Connected
              </span>
            </div>

            {/* Mobile swipe indicator */}
            <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-slate-400 sm:hidden">
              <span>&larr; Swipe table to view all columns &rarr;</span>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-3 font-semibold">Record ID</th>
                    <th className="pb-3 font-semibold">Date</th>
                    <th className="pb-3 font-semibold">Hospital</th>
                    <th className="pb-3 font-semibold">Doctor &amp; Specialty</th>
                    <th className="pb-3 font-semibold">Visit Type</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {records.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-3 font-mono font-bold text-[#123B70]">
                        {rec.id}
                      </td>
                      <td className="py-3">{rec.date}</td>
                      <td className="py-3 font-medium">{rec.hospital}</td>
                      <td className="py-3">
                        <p className="font-semibold text-slate-900">{rec.doctor}</p>
                        <p className="text-[11px] text-slate-500">{rec.specialty}</p>
                      </td>
                      <td className="py-3">{rec.type}</td>
                      <td className="py-3">
                        <span className="inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => alert(`Viewing details for ${rec.id}`)}
                          className="font-bold text-[#1685D4] hover:underline"
                        >
                          View Rx &bull; Lab
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default Dashboard
