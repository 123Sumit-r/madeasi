function App() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#123B70]">
      <header className="border-b border-slate-200 bg-[#123B70] text-[#FFFFFF]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/favicon.svg"
              alt="MADEASI logo"
              className="h-9 w-9 rounded-lg"
            />
            <div>
              <span className="text-lg font-bold tracking-wide text-[#FFFFFF]">
                MADEASI
              </span>
              <span className="ml-2 rounded-full bg-[#13B8A6]/20 px-2.5 py-0.5 text-xs font-medium text-[#13B8A6]">
                Ma-Day-Ah-See
              </span>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-200">
            Unified Digital Healthcare Platform
          </span>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center bg-gradient-to-b from-[#FFFFFF] to-slate-50 px-6 py-16 text-center">
        <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-[#FFFFFF] p-10 shadow-sm">
          <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full bg-[#13B8A6]/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#13B8A6] uppercase">
            <span className="h-2 w-2 rounded-full bg-[#13B8A6]" />
            Lifetime Digital Health ID Platform
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-[#123B70] sm:text-5xl">
            MADEASI
          </h1>

          <p className="mt-2 text-base font-semibold text-[#1685D4]">
            MADEASI – Unified Digital Healthcare Platform
          </p>

          <p className="mt-4 text-lg font-medium text-slate-700">
            One Identity. Every Health Journey.
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Pronunciation: <span className="font-medium text-[#123B70]">Ma-Day-Ah-See</span>
          </p>

          <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="h-1.5 w-8 rounded-full bg-[#123B70]" />
              <p className="mt-3 text-sm font-semibold text-[#123B70]">
                Digital Health ID
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Unified patient records across hospitals.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="h-1.5 w-8 rounded-full bg-[#1685D4]" />
              <p className="mt-3 text-sm font-semibold text-[#123B70]">
                Smart Hospital Queue
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Streamlined outpatient booking &amp; tokens.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="h-1.5 w-8 rounded-full bg-[#13B8A6]" />
              <p className="mt-3 text-sm font-semibold text-[#123B70]">
                AI Health Insights
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Triage guidance &amp; wait-time estimation.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-[#FFFFFF] py-4 text-center text-xs text-slate-500">
        MADEASI – Unified Digital Healthcare Platform &middot; One Identity. Every Health Journey.
      </footer>
    </div>
  )
}

export default App
