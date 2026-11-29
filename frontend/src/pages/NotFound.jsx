import { Link } from 'react-router-dom'
import { FileQuestion, Home as HomeIcon, Activity, ArrowLeft } from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-[#123B70]">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:py-16 sm:px-6 lg:px-8">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-10">
          {/* Badge */}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600 shadow-xs">
            <FileQuestion className="h-8 w-8" />
          </div>

          <span className="mt-5 inline-block rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
            Error 404 &bull; Page Not Found
          </span>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#123B70] sm:text-4xl">
            Healthcare Record / Route Missing
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            The page, OPD room, or record you are searching for does not exist,
            has been relocated, or is temporarily unavailable under MADEASI.
          </p>

          {/* Action buttons */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#123B70] px-5 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-[#0f2e57] sm:w-auto"
            >
              <HomeIcon className="h-4 w-4" />
              <span>Back to Home</span>
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-xs font-bold text-[#123B70] shadow-xs transition hover:bg-slate-50 sm:w-auto"
            >
              <Activity className="h-4 w-4 text-[#1685D4]" />
              <span>Live OPD Queue</span>
            </Link>
          </div>

          <div className="mt-8 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => window.history.back()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Go back to previous page</span>
            </button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default NotFound
