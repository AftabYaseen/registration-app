'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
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

// ── PRICING TIERS ────────────────────────────────────────────────────────────
const TIERS = [
  { name: 'Starter',      price: '$29',  users: 'Up to 5',  highlight: false },
  { name: 'Growth',       price: '$59',  users: 'Up to 10', highlight: false },
  { name: 'Professional', price: '$99',  users: 'Up to 25', highlight: true  },
  { name: 'Expanded',     price: '$149', users: 'Up to 50', highlight: false },
  { name: 'Custom',       price: '$199+',users: '50+',      highlight: false },
]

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
  const [loading, setLoading] = useState(true)
  const { logo: siteLogo } = useSiteLogo()

  useEffect(() => {
    async function checkAuth() {
      try {
        const currentUser = await getCurrentUser()
        setUser(currentUser)
      } catch (error) {
        console.error('Auth check failed:', error)
      } finally {
        setLoading(false)
      }
    }
    checkAuth()
  }, [])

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
              <a href="#features"   className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Features</a>
              <a href="#pricing"    className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Pricing</a>
              <a href="#philosophy" className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Philosophy</a>
              <a href="#contact"    className="text-sm font-medium text-gray-700 hover:text-primary transition-colors">Contact</a>
            </nav>

            <div className="flex items-center gap-3">
              {loading ? (
                <div className="w-24 h-9 bg-gray-100 animate-pulse rounded-lg"></div>
              ) : user ? (
                <>
                  <Link href="/events" className="hidden sm:inline-block px-4 py-2 text-sm font-medium text-gray-700 hover:text-primary transition-colors">
                    Browse Events
                  </Link>
                  <Link href="/dashboard" className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
                    Dashboard
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/login" className="hidden sm:inline-block px-4 py-2 text-sm font-medium text-gray-700 hover:text-primary transition-colors">
                    Sign In
                  </Link>
                  <Link href="/register" className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
                    Request Access
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ── HERO ───────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-gray-100">
        <div className="absolute inset-0 bg-gradient-to-b from-primary-50/40 via-white to-white pointer-events-none"></div>
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-primary-50 border border-primary-200 rounded-full mb-8">
            <CheckCircleIcon className="w-4 h-4 text-primary-600" />
            <span className="text-xs font-semibold text-primary-700 uppercase tracking-wider">
              Simple. Solid. People first.
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-gray-900 leading-tight tracking-tight mb-6">
            Meet at the Roc.
            <br />
            <span className="text-primary">Registration made simple.</span>
          </h1>

          <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto leading-relaxed mb-10">
            Event registration and check-in for entrepreneurs, micro-businesses, and small
            organizations. No per-ticket fees. No revenue share. No long-term contracts.
          </p>

          {!user && !loading && (
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/register" className="inline-flex items-center justify-center gap-2 px-6 py-3 text-base font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors shadow-sm">
                Request Access
              </Link>
              <Link href="#contact" className="inline-flex items-center justify-center gap-2 px-6 py-3 text-base font-semibold bg-white text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                Book a Demo
              </Link>
            </div>
          )}

          {user && !loading && (
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/dashboard" className="inline-flex items-center justify-center gap-2 px-6 py-3 text-base font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors shadow-sm">
                <ChartIcon className="w-5 h-5" />
                Go to Dashboard
              </Link>
              <Link href="/events/create" className="inline-flex items-center justify-center gap-2 px-6 py-3 text-base font-semibold bg-white text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                <CalendarIcon className="w-5 h-5" />
                Create Event
              </Link>
            </div>
          )}

          <div className="mt-12 flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-gray-500">
            <span className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-primary-600" /> No per-ticket fees</span>
            <span className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-primary-600" /> No revenue share</span>
            <span className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-primary-600" /> No long-term contracts</span>
          </div>
        </div>
      </section>

      {/* ── ABOUT / WHAT IS AT THE ROC ─────────────────────────────────────── */}
      <section id="about" className="py-20 sm:py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">What is At The Roc?</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-6">
              Built for real events, real people, real budgets.
            </h2>
            <p className="text-lg text-gray-600 leading-relaxed mb-4">
              At The Roc is a user-friendly registration and check-in app built for
              entrepreneurs, micro-businesses, and small organizations that host events,
              trainings, workshops, conferences, and community gatherings.
            </p>
            <p className="text-lg text-gray-600 leading-relaxed">
              It focuses on what matters most: ease of use, reliability, and affordability,
              without the complexity or high fees of enterprise platforms.
            </p>
          </div>
        </div>
      </section>

      {/* ── WHY AT THE ROC ─────────────────────────────────────────────────── */}
      <section className="py-20 sm:py-24 bg-gray-50 border-y border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">Why At The Roc</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
              Simple and effective now. Room to grow later.
            </h2>
            <p className="text-base text-gray-600 max-w-2xl mx-auto">
              Many registration platforms are powerful but expensive, complex, and
              overwhelming. We took a different path.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {WHY.map((w, i) => (
              <div key={w.title} className="bg-white border border-gray-200 rounded-xl p-6 hover:border-primary-300 hover:shadow-sm transition-all">
                <div className="w-10 h-10 bg-primary-50 text-primary-600 rounded-lg flex items-center justify-center mb-4 font-bold">
                  {String(i + 1).padStart(2, '0')}
                </div>
                <h3 className="text-base font-semibold text-gray-900 mb-2">{w.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{w.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CORE FEATURES ──────────────────────────────────────────────────── */}
      <section id="features" className="py-20 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">Core features</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
              Everything you need to run an event.
            </h2>
            <p className="text-base text-gray-600 max-w-2xl mx-auto">
              Functional today. Reliable every day. Designed to grow with you.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-white border border-gray-200 rounded-xl p-6 hover:border-primary-300 hover:shadow-md transition-all">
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
          <div className="text-center mb-14">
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
            {TIERS.map((t) => (
              <div
                key={t.name}
                className={`rounded-xl p-6 transition-all ${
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
                    {t.price}
                  </span>
                  <span className={`text-sm ${t.highlight ? 'text-white/80' : 'text-gray-500'}`}>
                    {' '}/ month
                  </span>
                </div>
                <p className={`text-sm mb-5 ${t.highlight ? 'text-white/80' : 'text-gray-500'}`}>
                  {t.users} internal users
                </p>
                <ul className="space-y-2 text-sm">
                  {['Unlimited attendees', 'Registration & payments', 'QR check-in', 'Reports & insights'].map((p) => (
                    <li key={p} className="flex items-start gap-2">
                      <CheckCircleIcon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${t.highlight ? 'text-white' : 'text-primary-600'}`} />
                      <span className={t.highlight ? 'text-white/95' : 'text-gray-700'}>{p}</span>
                    </li>
                  ))}
                </ul>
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
                Request Access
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
      <footer className="bg-gray-950 text-gray-400 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div>
              <h4 className="text-base font-semibold text-white mb-3">At The Roc</h4>
              <p className="text-sm leading-relaxed">
                A solid place to gather and get started. Registration made simple, reliable,
                and affordable.
              </p>
            </div>
            <div>
              <h5 className="text-sm font-semibold text-white mb-3">Product</h5>
              <ul className="space-y-2 text-sm">
                <li><a href="#features" className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#pricing"  className="hover:text-white transition-colors">Pricing</a></li>
                <li><Link href="/events" className="hover:text-white transition-colors">Browse Events</Link></li>
              </ul>
            </div>
            <div>
              <h5 className="text-sm font-semibold text-white mb-3">Account</h5>
              <ul className="space-y-2 text-sm">
                <li><Link href="/login"    className="hover:text-white transition-colors">Sign In</Link></li>
                <li><Link href="/register" className="hover:text-white transition-colors">Request Access</Link></li>
                <li><Link href="/dashboard" className="hover:text-white transition-colors">Dashboard</Link></li>
              </ul>
            </div>
            <div>
              <h5 className="text-sm font-semibold text-white mb-3">Legal</h5>
              <ul className="space-y-2 text-sm">
                <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy</Link></li>
                <li><Link href="/terms"   className="hover:text-white transition-colors">Terms</Link></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-800 mt-10 pt-6 text-center text-sm">
            © {new Date().getFullYear()} At The Roc. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  )
}
