import { Link } from 'react-router-dom'
import {
  CreditCard,
  Clock,
  Bot,
  FileText,
  BedDouble,
  Pill,
  ArrowRight,
  Shield,
  Zap,
  Activity,
  UserCheck,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import ServiceCard from '../components/ServiceCard'
import FeatureCard from '../components/FeatureCard'

function Home() {
  const services = [
    {
      icon: CreditCard,
      title: 'Lifetime Digital Health ID',
      description:
        'A single, persistent health identity linking patient records, diagnoses, and lab results across all participating hospitals.',
      badge: 'Core Identity',
      color: 'navy',
      to: '/register',
    },
    {
      icon: Clock,
      title: 'Smart OPD Queue Management',
      description:
        'Real-time outpatient queue token generation, live department tracking, and estimated wait-time updates right on your phone.',
      badge: 'Live Token',
      color: 'blue',
      to: '/dashboard',
    },
    {
      icon: Bot,
      title: 'AI Symptom Triage Guidance',
      description:
        'FastAPI-powered AI assistant that suggests appropriate medical departments and predicts consultation wait times based on symptoms.',
      badge: 'AI Microservice',
      color: 'teal',
      to: '/dashboard',
    },
    {
      icon: FileText,
      title: 'Inter-Hospital EHR Exchange',
      description:
        'Standardized Electronic Health Records enabling authorized doctors across hospitals to view previous medical history securely.',
      badge: 'Interoperable',
      color: 'navy',
      to: '/dashboard',
    },
    {
      icon: BedDouble,
      title: 'Emergency Bed Availability',
      description:
        'City-wide real-time dashboard tracking vacant ICU, oxygen, and general beds across multi-specialty network hospitals.',
      badge: 'Real-Time',
      color: 'blue',
      to: '/dashboard',
    },
    {
      icon: Pill,
      title: 'Standardized E-Prescriptions',
      description:
        'Digital, error-free prescriptions linked directly to patient Health IDs for streamlined pharmacy dispatch and future refilling.',
      badge: 'Zero Errors',
      color: 'teal',
      to: '/dashboard',
    },
  ]

  const features = [
    {
      icon: Shield,
      title: 'One Identity Across All Hospitals',
      description:
        'No duplicate registrations or repeated paperwork. Your Health ID travels with you from primary clinics to tertiary super-specialty hospitals.',
      highlight: 'ABDM Compatible',
      accentColor: '#123B70',
    },
    {
      icon: Zap,
      title: 'Zero Waiting Room Chaos',
      description:
        'Book your consultation token from home, track live queue movement, and arrive precisely when your turn is approaching.',
      highlight: 'Smart Tokens',
      accentColor: '#1685D4',
    },
    {
      icon: Activity,
      title: 'AI Wait-Time & Triage Insights',
      description:
        'Trained AI models analyze historical outpatient throughput to provide accurate queue arrival windows and triage priority scoring.',
      highlight: 'FastAPI Microservice',
      accentColor: '#13B8A6',
    },
    {
      icon: UserCheck,
      title: 'Role-Based Privacy & Security',
      description:
        'Strict role-based access control (RBAC). Only authenticated doctors and authorized hospital staff access records with explicit patient consent.',
      highlight: 'Encrypted & Safe',
      accentColor: '#123B70',
    },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#123B70]">
      <Navbar />

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 via-white to-slate-50/50 py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 rounded-full border border-[#13B8A6]/30 bg-[#13B8A6]/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#13B8A6] uppercase shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#13B8A6] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#13B8A6]" />
              </span>
              Lifetime Digital Health ID Platform
            </div>

            {/* Main Brand Title */}
            <h1 className="mt-6 text-3xl font-black tracking-tight text-[#123B70] sm:text-5xl lg:text-6xl">
              MADEASI
            </h1>

            <p className="mt-2 text-lg font-bold text-[#1685D4] sm:text-xl">
              MADEASI – Unified Digital Healthcare Platform
            </p>

            <p className="mt-3 text-xl font-medium text-slate-700 sm:text-2xl">
              One Identity. Every Health Journey.
            </p>

            <p className="mt-2 text-xs text-slate-500">
              Pronunciation:{' '}
              <span className="font-semibold text-[#123B70]">
                Ma-Day-Ah-See
              </span>
            </p>

            <p className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              A unified digital healthcare ecosystem connecting patient records
              across multiple hospitals, eliminating outpatient queue chaos with
              smart live tokens, and delivering AI-powered triage insights.
            </p>

            {/* Hero CTAs */}
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/register"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#123B70] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0e2c54] sm:w-auto"
              >
                <span>Create Lifetime Health ID</span>
                <ArrowRight className="h-4 w-4 text-[#13B8A6]" />
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-[#123B70] shadow-xs transition hover:border-[#123B70] hover:bg-slate-50 sm:w-auto"
              >
                <Activity className="h-4 w-4 text-[#1685D4]" />
                <span>View Live OPD Queue</span>
              </Link>
            </div>

            {/* Metrics Ribbon */}
            <div className="mt-12 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:mt-14 sm:grid-cols-4 sm:gap-4 sm:p-6">
              <div>
                <p className="text-2xl font-black text-[#123B70]">10+</p>
                <p className="text-xs font-semibold text-slate-500">
                  Network Hospitals
                </p>
              </div>
              <div>
                <p className="text-2xl font-black text-[#1685D4]">1 Unified</p>
                <p className="text-xs font-semibold text-slate-500">
                  Lifetime Health ID
                </p>
              </div>
              <div>
                <p className="text-2xl font-black text-[#13B8A6]">0s</p>
                <p className="text-xs font-semibold text-slate-500">
                  Record Loss
                </p>
              </div>
              <div>
                <p className="text-2xl font-black text-[#123B70]">24/7</p>
                <p className="text-xs font-semibold text-slate-500">
                  AI Triage Assist
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* HEALTHCARE SERVICES SECTION */}
        <section id="services" className="bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <span className="text-xs font-bold tracking-wider text-[#1685D4] uppercase">
                Integrated Healthcare Ecosystem
              </span>
              <h2 className="mt-2 text-3xl font-extrabold text-[#123B70] sm:text-4xl">
                Core Healthcare Services
              </h2>
              <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
                Everything required to digitize and synchronize your hospital
                visits, consultations, and medical history.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {services.map((service, index) => (
                <ServiceCard key={index} {...service} />
              ))}
            </div>
          </div>
        </section>

        {/* PLATFORM FEATURES SECTION */}
        <section id="features" className="bg-slate-50 py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <span className="text-xs font-bold tracking-wider text-[#13B8A6] uppercase">
                Why Choose MADEASI
              </span>
              <h2 className="mt-2 text-3xl font-extrabold text-[#123B70] sm:text-4xl">
                Engineered for Modern Healthcare
              </h2>
              <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
                Solving the real-world fragmentation of Indian outpatient
                departments with intelligent software architecture.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
              {features.map((feature, index) => (
                <FeatureCard key={index} {...feature} />
              ))}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS (3-STEP WORKFLOW) */}
        <section className="bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <span className="text-xs font-bold tracking-wider text-[#1685D4] uppercase">
                Seamless Patient Journey
              </span>
              <h2 className="mt-2 text-3xl font-extrabold text-[#123B70] sm:text-4xl">
                How MADEASI Works in 3 Simple Steps
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#123B70] text-sm font-black text-white">
                  1
                </span>
                <h3 className="mt-4 text-base font-bold text-[#123B70]">
                  Register Unique Health ID
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Create your 14-digit Lifetime Digital Health ID once. All your
                  future hospital visits and reports link to this ID.
                </p>
              </div>

              <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1685D4] text-sm font-black text-white">
                  2
                </span>
                <h3 className="mt-4 text-base font-bold text-[#123B70]">
                  Book OPD &amp; Live Queue Token
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Select doctor and hospital department. Receive a live token
                  with estimated queue wait-time updates.
                </p>
              </div>

              <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#13B8A6] text-sm font-black text-white">
                  3
                </span>
                <h3 className="mt-4 text-base font-bold text-[#123B70]">
                  Consult &amp; Sync Records
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  The doctor accesses authorized past history and issues digital
                  e-prescriptions automatically stored in your profile.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* CALL TO ACTION (CTA) SECTION */}
        <section className="bg-gradient-to-r from-[#123B70] via-[#0f3463] to-[#123B70] py-16 text-white">
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Ready to Experience Seamless Healthcare?
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-200 sm:text-base">
              Say goodbye to crowded hospital lines and missing paper records.
              Get your MADEASI Lifetime Health ID today.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/register"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#13B8A6] px-6 py-3.5 text-sm font-bold text-[#123B70] shadow-sm transition hover:bg-[#11a494] sm:w-auto"
              >
                <span>Get Started — It's Free</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-400 bg-transparent px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10 sm:w-auto"
              >
                <span>Already Have a Health ID? Sign In</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default Home
