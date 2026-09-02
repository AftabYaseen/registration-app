'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import { useSiteLogo } from '@/lib/hooks/useLogo'
import {
  TicketIcon,
  MoneyIcon,
  CheckCircleIcon,
  ChartIcon,
  CalendarIcon,
  UserIcon,
  UsersIcon,
} from '@/components/ui/Icons'
import ProfileDropdown from '@/components/ui/ProfileDropdown'
import { PACKAGES } from '@/lib/stripe/packages'

// ── CORE FEATURE GROUPS ──────────────────────────────────────────────────────
const FEATURES = [
  {
    title: 'Registration & Payments',
    desc: 'Custom forms by attendee type, multiple ticket options, secure payments, promo codes, invoices, and receipts.',
    points: [
      'Custom registration forms',
      'General, VIP, group, student tickets',
      'Secure payment processing',
      'Promo codes, discounts, invoices',
    ],
  },
  {
    title: 'Attendee Check-In',
    desc: 'QR and badge scanning, fast on-site sign-in, and manual options with per-session attendance tracking.',
    points: [
      'QR code and badge scanning',
      'Fast on-site sign-in',
      'Manual check-in fallback',
      'Per-session attendance tracking',
    ],
  },
  {
    title: 'Role-Based Access',
    desc: 'Support attendees, speakers, staff, volunteers, and guests with a dedicated speaker portal and scheduling.',
    points: [
      'Attendee, speaker, staff, volunteer roles',
      'Speaker portal with bios and materials',
      'Volunteer scheduling and assignments',
      'Granular permissions',
    ],
  },
  {
    title: 'Communication',
    desc: 'Automated confirmations and reminders, targeted email messaging, plus optional SMS for critical updates.',
    points: [
      'Automated confirmations',
      'Reminder emails',
      'Targeted group messaging',
      'Optional SMS alerts',
    ],
  },
  {
    title: 'Reporting & Insights',
    desc: 'Attendance and check-in reports, revenue and payment tracking, and post-event feedback and surveys.',
    points: [
      'Attendance and check-in reports',
      'Revenue and payment tracking',
      'Post-event feedback surveys',
      'Exportable data',
    ],
  },
  {
    title: 'Accessible & Secure',
    desc: 'ADA-conscious design, multi-language support, secure storage, and role-based access control.',
    points: [
      'ADA-conscious design',
      'Multi-language support',
      'Secure data storage',
      'Privacy and data compliance',
    ],
  },
]

// ── WHY AT THE ROC POINTS ────────────────────────────────────────────────────
const WHY = [
  { title: 'Fast, intuitive setup',       desc: 'Get your first event live in minutes, not days.' },
  { title: 'No per-ticket fees',          desc: 'Keep every dollar your events bring in. No revenue share.' },
  { title: 'Predictable, transparent',    desc: 'Flat monthly pricing. No surprises, no contracts.' },
  { title: 'Built for real events',       desc: 'Designed for entrepreneurs and small teams, not enterprise overhead.' },
]

export default function HomePage() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const { logo: siteLogo } = useSiteLogo()

  useEffect(() => {
    async function checkAuth() {
      try {
        const currentUser = await getCurrentUser()
        setUser(currentUser)
        if (currentUser) {
          const userProfile = await getUserProfile(currentUser.id)
          setProfile(userProfile)
        }
      } catch (error) {
        console.error('Auth check failed:', error)
      } finally {
        setLoading(false)
      }
    }
    checkAuth()
  }, [])

  // Scroll-reveal: watch all .reveal elements and add .in-view when they enter viewport
  useEffect(() => {
    if (typeof window === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    )
    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [loading])

  return (
    <div className="min-h-screen bg-white">
      {/* ── HEADER ─────────────────────────────────────────────────────────── */}
      <header className="bg-white/95 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <Link href="/" className="flex items-center gap-3 group">
              {siteLogo ? (
                <img
                  src={siteLogo}
                  alt="At The Roc"
                  className="h-10 w-10 object-contain rounded-lg"
                />
              ) : (
                <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                  <TicketIcon className="w-6 h-6 text-white" />
                </div>
              )}
              <span className="text-xl font-bold text-gray-900">At The Roc</span>
            </Link>

            <nav className="hidden md:flex items-center gap-8">
              <Link href="/browse"  className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Browse Events</Link>
              <a href="#features"   className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Features</a>
              <a href="#pricing"    className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Pricing</a>
              <a href="#philosophy" className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Philosophy</a>
              <a href="/contact"    className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Contact</a>
            </nav>

            <div className="flex items-center gap-3">
              {loading ? (
                <div className="w-24 h-9 bg-gray-100 animate-pulse rounded-lg"></div>
              ) : user ? (
                <>
                  <Link href="/browse" className="hidden sm:inline-block px-4 py-2 text-sm font-medium text-gray-700 hover:text-primary transition-colors">
                    Browse Events
                  </Link>
                  <ProfileDropdown profile={profile} />
                </>
              ) : (
                <>
                  <Link href="/login" className="hidden sm:inline-block px-4 py-2 text-sm font-medium text-gray-700 hover:text-primary transition-colors">
                    Sign In
                  </Link>
                  <Link href="/register" className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
                    Sign Up
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ── HERO ───────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-gray-950">
        {/* Glow accents */}
        <div className="absolute -top-32 right-0 w-[700px] h-[700px] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--color-primary) 18%, transparent) 0%, transparent 70%)' }} />
        <div className="absolute bottom-0 -left-40 w-[500px] h-[500px] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--color-secondary) 10%, transparent) 0%, transparent 70%)' }} />
        {/* Subtle grid texture */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none"
          style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }} />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">

            {/* ── Left: copy ── */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-white/10 border border-white/20 rounded-full mb-8 backdrop-blur-sm">
                <span className="relative flex w-2 h-2">
                  <span className="absolute inline-flex w-full h-full rounded-full bg-primary opacity-70 animate-ping"></span>
                  <span className="relative inline-flex w-2 h-2 rounded-full bg-primary"></span>
                </span>
                <span className="text-xs font-semibold text-white/80 uppercase tracking-wider">14-day free trial — no credit card</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold text-white leading-[1.06] tracking-tight mb-6">
                Run events.<br />
                <span style={{ color: 'var(--color-primary)' }}>Keep</span> every dollar.
              </h1>

              <p className="text-lg text-gray-300 leading-relaxed mb-8 max-w-lg">
                Event registration and check-in for entrepreneurs and small teams.
                Flat monthly pricing. Unlimited attendees. <strong className="text-white font-semibold">Zero per-ticket fees — ever.</strong>
              </p>

              {!user && !loading && (
                <div className="flex flex-col sm:flex-row gap-3 mb-10">
                  <Link href="/register"
                    className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-white rounded-lg transition-all hover:brightness-110 hover:-translate-y-0.5 hover:shadow-lg"
                    style={{ background: 'var(--color-primary)' }}>
                    Start Free Trial
                    <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
                  </Link>
                  <Link href="/browse"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-white bg-white/10 border border-white/20 rounded-lg hover:bg-white/15 transition-all backdrop-blur-sm">
                    Browse Events
                  </Link>
                </div>
              )}

              {user && !loading && (
                <div className="flex flex-col sm:flex-row gap-3 mb-10">
                  <Link href="/dashboard"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-white rounded-lg transition-all hover:brightness-110 hover:-translate-y-0.5"
                    style={{ background: 'var(--color-primary)' }}>
                    <ChartIcon className="w-5 h-5" />
                    Go to Dashboard
                  </Link>
                  <Link href="/events/create"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-white bg-white/10 border border-white/20 rounded-lg hover:bg-white/15 transition-all">
                    <CalendarIcon className="w-5 h-5" />
                    Create Event
                  </Link>
                </div>
              )}

              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-6 border-t border-white/10">
                {['No per-ticket fees', 'No revenue share', 'Cancel anytime'].map((t) => (
                  <span key={t} className="flex items-center gap-1.5 text-sm text-gray-400">
                    <CheckCircleIcon className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--color-primary)' }} />
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* ── Right: mock event card ── */}
            <div className="hidden lg:flex flex-col gap-4 items-center">
              {/* Main event card */}
              <div className="w-full max-w-sm bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
                {/* Card header */}
                <div className="px-5 py-4 border-b border-white/10" style={{ background: 'color-mix(in srgb, var(--color-primary) 25%, transparent)' }}>
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/60 mb-1">Upcoming Event</p>
                  <p className="text-base font-bold text-white">Annual Business Summit 2025</p>
                  <p className="text-xs text-white/60 mt-0.5">Oct 15 · Chicago, IL</p>
                </div>
                {/* Ticket types */}
                <div className="px-5 py-4 space-y-2.5">
                  {[
                    { label: 'VIP Early Access', price: '$299', sel: false },
                    { label: 'Professional',     price: '$149', sel: true },
                    { label: 'Student',          price: '$49',  sel: false },
                  ].map((tk) => (
                    <div key={tk.label}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-all ${
                        tk.sel
                          ? 'border-primary bg-primary/20 text-white'
                          : 'border-white/10 text-white/60 bg-white/5'
                      }`}>
                      <div className="flex items-center gap-2">
                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${tk.sel ? 'border-primary' : 'border-white/30'}`}>
                          {tk.sel && <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--color-primary)' }} />}
                        </div>
                        <span className="text-sm font-medium">{tk.label}</span>
                      </div>
                      <span className={`text-sm font-bold ${tk.sel ? 'text-white' : 'text-white/50'}`}>{tk.price}</span>
                    </div>
                  ))}
                </div>
                {/* Progress bar */}
                <div className="px-5 pb-4">
                  <div className="flex justify-between text-xs text-white/50 mb-1.5">
                    <span>Registrations</span>
                    <span className="font-semibold text-white/70">312 / 400</span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: '78%', background: 'var(--color-primary)' }} />
                  </div>
                </div>
                {/* Register button */}
                <div className="px-5 pb-5">
                  <div className="w-full py-2.5 rounded-lg text-sm font-semibold text-center text-gray-900"
                    style={{ background: 'var(--color-primary)' }}>
                    Register Now →
                  </div>
                </div>
              </div>

              {/* Floating stat chip */}
              <div className="self-end mr-4 bg-white/10 backdrop-blur-md border border-white/15 rounded-xl px-4 py-3 flex items-center gap-3 shadow-lg">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: 'color-mix(in srgb, var(--color-primary) 20%, transparent)' }}>
                  <UsersIcon className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                </div>
                <div>
                  <p className="text-xs text-white/50">Checked in today</p>
                  <p className="text-sm font-bold text-white">247 attendees</p>
                </div>
                <span className="relative flex w-2 h-2 ml-1">
                  <span className="absolute inline-flex w-full h-full rounded-full opacity-60 animate-ping" style={{ background: 'var(--color-primary)' }}></span>
                  <span className="relative inline-flex w-2 h-2 rounded-full" style={{ background: 'var(--color-primary)' }}></span>
                </span>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── ABOUT + WHY (combined) ─────────────────────────────────────────── */}
      <section id="about" className="py-20 sm:py-28 bg-gray-50 border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          {/* Header */}
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 mb-16">
            <div className="lg:col-span-5 reveal">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">Built differently</p>
              <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-bold text-gray-900 leading-[1.1] tracking-tight">
                A registration platform that respects your budget and your time.
              </h2>
            </div>
            <div className="lg:col-span-7 lg:pt-3 reveal reveal-d2">
              <p className="text-lg text-gray-600 leading-relaxed mb-4">
                Most registration platforms are powerful but expensive, complex, and overwhelming.
                They charge per ticket, take a cut of every sale, and lock you into long contracts.
              </p>
              <p className="text-lg text-gray-700 font-medium leading-relaxed">
                At The Roc takes a different path. Built for entrepreneurs, micro-businesses, and
                small teams who need their tools to be simple, solid, and genuinely affordable.
              </p>
            </div>
          </div>

          {/* Stats band */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-gray-200 rounded-2xl overflow-hidden border border-gray-200 mb-16">
            {[
              { stat: '$0',         label: 'Per-ticket fees',     sub: 'You keep every dollar' },
              { stat: '< 10 min',   label: 'To launch an event',  sub: 'No setup calls required' },
              { stat: 'Unlimited',  label: 'Attendees per event', sub: 'On every plan' },
              { stat: 'Month-to-month', label: 'Billing',         sub: 'Cancel anytime' },
            ].map((s, i) => (
              <div key={s.label} className={`bg-white p-6 sm:p-7 reveal reveal-d${i + 1}`}>
                <p className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1 tracking-tight">{s.stat}</p>
                <p className="text-sm font-semibold text-gray-900">{s.label}</p>
                <p className="text-xs text-gray-500 mt-1">{s.sub}</p>
              </div>
            ))}
          </div>

          {/* Why cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {WHY.map((w, i) => (
              <div key={w.title} className={`bg-white border border-gray-200 rounded-xl p-6 hover:border-primary-300 hover:shadow-md transition-all reveal reveal-d${i + 1}`}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-9 h-9 bg-primary text-white rounded-lg flex items-center justify-center text-sm font-bold">
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <h3 className="text-base font-semibold text-gray-900">{w.title}</h3>
                </div>
                <p className="text-sm text-gray-600 leading-relaxed">{w.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CORE FEATURES ──────────────────────────────────────────────────── */}
      <section id="features" className="py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14 reveal">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">Core features</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
              Everything you need to run an event.
            </h2>
            <p className="text-base text-gray-600 max-w-2xl mx-auto">
              Functional today. Reliable every day. Designed to grow with you.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f, i) => (
              <div key={f.title} className={`bg-white border border-gray-200 rounded-xl p-6 hover:border-primary-300 hover:shadow-md transition-all reveal reveal-d${(i % 3) + 1}`}>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{f.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed mb-5">{f.desc}</p>
                <ul className="space-y-2">
                  {f.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-gray-700">
                      <CheckCircleIcon className="w-4 h-4 text-primary-600 mt-0.5 flex-shrink-0" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ────────────────────────────────────────────────────────── */}
      <section id="pricing" className="py-20 sm:py-24 bg-gray-50 border-y border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14 reveal">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">Simple, transparent pricing</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
              Priced for entrepreneurs and small organizations.
            </h2>
            <p className="text-base text-gray-600 max-w-2xl mx-auto">
              One-time setup from $750 to $1,250. Annual maintenance $600/year. Then choose
              the monthly plan that fits your team.
            </p>
          </div>

          {/* Pricing cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {PACKAGES.map((t, i) => (
                <div
                  key={t.id}
                  className={`rounded-xl p-6 transition-all flex flex-col reveal reveal-d${i + 1} ${
                    t.highlight
                      ? 'bg-primary text-white border-2 border-primary shadow-lg lg:scale-105'
                      : 'bg-white border border-gray-200 hover:border-primary-300'
                  }`}
                >
                  {t.highlight && (
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/90 mb-2">
                      Most popular
                    </p>
                  )}
                  <h3 className={`text-lg font-bold mb-2 ${t.highlight ? 'text-white' : 'text-gray-900'}`}>
                    {t.name}
                  </h3>
                  <div className="mb-1">
                    <span className={`text-3xl font-bold ${t.highlight ? 'text-white' : 'text-gray-900'}`}>
                      {t.priceDisplay}
                    </span>
                    <span className={`text-sm ${t.highlight ? 'text-white/80' : 'text-gray-500'}`}>
                      {' '}/ month
                    </span>
                  </div>
                  <p className={`text-sm mb-5 ${t.highlight ? 'text-white/80' : 'text-gray-500'}`}>
                    {t.users} internal users
                  </p>
                  <ul className="space-y-2 text-sm mb-6 flex-1">
                    {t.features.slice(0, 4).map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <CheckCircleIcon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${t.highlight ? 'text-white' : 'text-primary-600'}`} />
                        <span className={t.highlight ? 'text-white/95' : 'text-gray-700'}>{p}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/register"
                    className={`block w-full py-2.5 rounded-lg text-center text-sm font-semibold transition-colors ${
                      t.highlight
                        ? 'bg-white text-primary hover:bg-gray-100'
                        : 'bg-primary text-white hover:bg-primary-600'
                    }`}
                  >
                    Start free trial
                  </Link>
                </div>
              ))}
            </div>

          <div className="mt-10 flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm">
            <span className="flex items-center gap-2 text-gray-700"><CheckCircleIcon className="w-4 h-4 text-primary-600" /> No per-ticket fees</span>
            <span className="flex items-center gap-2 text-gray-700"><CheckCircleIcon className="w-4 h-4 text-primary-600" /> No revenue share</span>
            <span className="flex items-center gap-2 text-gray-700"><CheckCircleIcon className="w-4 h-4 text-primary-600" /> No long-term contracts</span>
          </div>
          <p className="mt-6 text-center text-sm text-gray-500">
            You grow your events. We don&apos;t take a cut.
          </p>
        </div>
      </section>

      {/* ── PHILOSOPHY ─────────────────────────────────────────────────────── */}
      <section id="philosophy" className="py-20 sm:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">The philosophy</p>
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-6">
            Meet at the rock.
          </h2>
          <p className="text-lg text-gray-600 leading-relaxed mb-4">
            At The Roc is inspired by the idea of meeting at the rock, a stable place
            where people come together, share information, and move forward with confidence.
          </p>
          <p className="text-lg text-gray-600 leading-relaxed">
            We are focused on building something solid, dependable, and useful first.
            The polish will come later. The foundation matters most.
          </p>
          <p className="mt-8 text-base font-medium text-gray-900 italic">
            Start simple. Grow intentionally. Meet at the Roc.
          </p>
        </div>
      </section>

      {/* ── FINAL CTA ──────────────────────────────────────────────────────── */}
      <section id="contact" className="py-20 sm:py-24 bg-gray-900 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">
            Ready to meet at the Roc?
          </h2>
          <p className="text-lg text-gray-300 mb-10 max-w-2xl mx-auto">
            If you&apos;re looking for a practical registration solution that respects your
            budget and supports your mission, At The Roc is ready for your next event.
          </p>
          {!user && (
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/register" className="inline-flex items-center justify-center px-6 py-3 text-base font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
                Sign Up Free
              </Link>
              <Link href="/login" className="inline-flex items-center justify-center px-6 py-3 text-base font-semibold bg-white text-gray-900 rounded-lg hover:bg-gray-100 transition-colors">
                Book a Demo
              </Link>
            </div>
          )}
          {user && (
            <Link href="/events/create" className="inline-flex items-center justify-center px-6 py-3 text-base font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
              Create Your Next Event
            </Link>
          )}
        </div>
      </section>

      {/* ── FOOTER ─────────────────────────────────────────────────────────── */}
      <footer className="bg-gray-950 text-gray-400">
        {/* Top: CTA strip */}
        <div className="border-b border-gray-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <p className="text-xl sm:text-2xl font-bold text-white mb-1">Start small. Grow steady.</p>
              <p className="text-sm text-gray-400">Built for the events you actually run.</p>
            </div>
            <div className="flex gap-3">
              <Link href="/register" className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
                Sign Up Free
              </Link>
              <Link href="/contact" className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold bg-white/5 text-white border border-white/10 rounded-lg hover:bg-white/10 transition-colors">
                Book a Demo
              </Link>
            </div>
          </div>
        </div>

        {/* Main grid */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-2 md:grid-cols-12 gap-10 md:gap-8">

            {/* Brand block */}
            <div className="col-span-2 md:col-span-4">
              <div className="flex items-center gap-3 mb-4">
                {siteLogo ? (
                  <img
                    src={siteLogo}
                    alt="At The Roc"
                    className="h-10 w-10 object-contain rounded-lg"
                  />
                ) : (
                  <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                    <TicketIcon className="w-6 h-6 text-white" />
                  </div>
                )}
                <span className="text-lg font-bold text-white">At The Roc</span>
              </div>
              <p className="text-sm leading-relaxed mb-6 max-w-xs">
                A solid place to gather and get started. Registration made simple, reliable,
                and affordable for the events you actually run.
              </p>
              <div className="space-y-2 text-sm">
                <a href="mailto:hello@attheroc.com" className="flex items-center gap-2 hover:text-white transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                  hello@attheroc.com
                </a>
                <p className="flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                  United States
                </p>
              </div>
            </div>

            {/* Product */}
            <div className="md:col-span-2">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Product</h5>
              <ul className="space-y-3 text-sm">
                <li><a href="#features"   className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#pricing"    className="hover:text-white transition-colors">Pricing</a></li>
                <li><a href="#philosophy" className="hover:text-white transition-colors">Philosophy</a></li>
                <li><Link href="/browse"  className="hover:text-white transition-colors">Browse Events</Link></li>
              </ul>
            </div>

            {/* Account */}
            <div className="md:col-span-2">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Account</h5>
              <ul className="space-y-3 text-sm">
                <li><Link href="/login"            className="hover:text-white transition-colors">Sign In</Link></li>
                <li><Link href="/register"         className="hover:text-white transition-colors">Sign Up</Link></li>
                <li><Link href="/dashboard"        className="hover:text-white transition-colors">Dashboard</Link></li>
                <li><Link href="/reset-password"   className="hover:text-white transition-colors">Reset Password</Link></li>
              </ul>
            </div>

            {/* Resources */}
            <div className="md:col-span-2">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Resources</h5>
              <ul className="space-y-3 text-sm">
                <li><a href="/contact" className="hover:text-white transition-colors">Contact</a></li>
                <li><a href="/contact" className="hover:text-white transition-colors">Book a Demo</a></li>
                <li><a href="#about"   className="hover:text-white transition-colors">About</a></li>
                <li><Link href="/how-to" className="hover:text-white transition-colors">How It Works</Link></li>
              </ul>
            </div>

            {/* Legal */}
            <div className="md:col-span-2">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Legal</h5>
              <ul className="space-y-3 text-sm">
                <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
                <li><Link href="/terms"   className="hover:text-white transition-colors">Terms of Service</Link></li>
                <li><a href="#" className="hover:text-white transition-colors">Security</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Accessibility</a></li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-gray-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
            <p className="text-gray-500">© {new Date().getFullYear()} At The Roc. All rights reserved.</p>
            <p className="text-gray-500 italic">Meet at the rock.</p>
            <div className="flex items-center gap-4">
              <a href="#" aria-label="Twitter" className="text-gray-500 hover:text-white transition-colors">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              </a>
              <a href="#" aria-label="LinkedIn" className="text-gray-500 hover:text-white transition-colors">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.063 2.063 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
              </a>
              <a href="#" aria-label="GitHub" className="text-gray-500 hover:text-white transition-colors">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
