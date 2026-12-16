'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { signInWithProvider } from '@/lib/auth/client'
import { useSiteLogo } from '@/lib/hooks/useLogo'
import Link from 'next/link'
import { PACKAGES } from '@/lib/stripe/packages'
import { redirectToAcceptHosted } from '@/lib/authorizenet/redirect'

// Public signup page. Self-registration roles:
//   - Attendee  -- registers for events, manages tickets
//   - Organizer / Business (role: organizer) -- creates & manages events
//
// Other roles (speaker, staff, volunteer, guest) exist in the system
// but are assigned internally by organizers, not self-selected here.

const BUSINESS_TYPE_GROUPS = [
  {
    label: 'Business & Professional Services',
    options: [
      'Consultant',
      'Coach (Business, Life, Executive, Career)',
      'Trainer / Facilitator',
      'Speaker / Author',
      'Professional Services Firm',
      'Marketing Agency',
      'Technology Company',
      'Financial Services',
      'Legal Services',
      'Human Resources / Recruiting',
      'Real Estate Services',
      'Other Business Services',
    ]
  },
  {
    label: 'Education & Training',
    options: [
      'Training Provider',
      'Educational Institution',
      'Tutoring Services',
      'Online Course Creator',
      'Workforce Development Organization',
      'Professional Certification Provider',
    ]
  },
  {
    label: 'Nonprofit & Community',
    options: [
      'Nonprofit Organization',
      'Community Organization',
      'Civic Organization',
      'Membership Association',
      'Chamber of Commerce',
      'Foundation',
      'Volunteer Organization',
    ]
  },
  {
    label: 'Health & Wellness',
    options: [
      'Health & Wellness Coach',
      'Fitness Professional',
      'Yoga / Meditation Instructor',
      'Nutrition Professional',
      'Wellness Center',
      'Healthcare Organization',
    ]
  },
  {
    label: 'Faith-Based',
    options: [
      'Church',
      'Ministry',
      'Faith-Based Organization',
      'Religious Education Program',
    ]
  },
  {
    label: 'Events & Entertainment',
    options: [
      'Event Planner',
      'Conference Organizer',
      'Festival Organizer',
      'Entertainment Company',
      'Arts Organization',
      'Cultural Organization',
    ]
  },
  {
    label: 'Food & Hospitality',
    options: [
      'Restaurant',
      'Caterer',
      'Hospitality Business',
      'Food Service Provider',
    ]
  },
  {
    label: 'Retail & E-Commerce',
    options: [
      'Retail Business',
      'E-Commerce Business',
      'Direct Sales Business',
    ]
  },
  {
    label: 'Manufacturing & Trades',
    options: [
      'Manufacturer',
      'Construction Company',
      'Skilled Trades Business',
      'Environmental Services Provider',
    ]
  },
  {
    label: 'Government & Public Sector',
    options: [
      'Government Agency',
      'Public Program',
      'Economic Development Organization',
    ]
  },
  {
    label: 'Startup & Entrepreneurship',
    options: [
      'Startup Founder',
      'Entrepreneur',
      'Small Business Owner',
      'Microbusiness Owner',
      'Business Incubator',
      'Business Accelerator',
    ]
  },
  {
    label: 'Personal & Special Interest',
    options: [
      'Hobby Group',
      'Club / Association',
      'Networking Group',
      'Support Group',
      'Alumni Group',
    ]
  },
]

export default function RegisterPage() {
  const router = useRouter()
  const { logo: siteLogo } = useSiteLogo()
  const [step, setStep] = useState(0) // 0 = role picker, 1 = package select (organizer), 2 = account details
  const [role, setRole] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedPackage, setSelectedPackage] = useState(null)
  const [socialLoading, setSocialLoading] = useState(false)

  const handleGoogleSignUp = async () => {
    setSocialLoading(true)
    setError('')
    try {
      // Store role so /profile/setup can pre-select it after OAuth returns
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('pending_role', role || 'attendee')
        if (selectedPackage) sessionStorage.setItem('pending_package', selectedPackage)
      }
      await signInWithProvider('google')
    } catch (err) {
      setError(err.message || 'Failed to sign in with Google')
      setSocialLoading(false)
    }
  }

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    // Management-only
    companyName: '',
    businessCategory: '',
    businessType: ''
  })

  const handleField = (e) => {
    const { name, value } = e.target
    // Changing the category clears the specific type
    if (name === 'businessCategory') {
      setForm((prev) => ({ ...prev, businessCategory: value, businessType: '' }))
    } else {
      setForm((prev) => ({ ...prev, [name]: value }))
    }
    setError('')
  }

  const pickRole = (r) => {
    setRole(r)
    setError('')
    if (r === 'organizer') {
      setStep(1) // show package selection for organizer
    } else {
      setStep(2) // skip package selection for attendee/volunteer
    }
  }

  const validate = () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError('First and last name are required')
      return false
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError('Please enter a valid email address')
      return false
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters')
      return false
    }
    if (!/[A-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      setError('Password must contain at least one uppercase letter and one number')
      return false
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match')
      return false
    }
    if (role === 'organizer') {
      if (!form.companyName.trim()) {
        setError('Company name is required for organizer accounts')
        return false
      }
      if (!form.businessCategory) {
        setError('Please select your business category')
        return false
      }
      if (!form.businessType) {
        setError('Please select your specific business type')
        return false
      }
    }
    return true
  }

  const buildRedirectUrl = () => {
    const base =
      process.env.NEXT_PUBLIC_APP_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '')
    return base ? `${base.replace(/\/$/, '')}/auth/callback` : undefined
  }

  const handleSubmit = async () => {
    if (!validate()) return
    setLoading(true)
    const supabase = createClient()

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: {
          emailRedirectTo: buildRedirectUrl(),
          data: {
            full_name: `${form.firstName.trim()} ${form.lastName.trim()}`,
            role,
            first_name: form.firstName.trim(),
            last_name: form.lastName.trim(),
            company_name: form.companyName.trim() || null,
            business_type: form.businessType || null,
            is_organization_owner: role === 'organizer'
          }
        }
      })

      if (typeof window !== 'undefined') {
        sessionStorage.setItem('registration_role', role)
      }

      if (authError) throw authError
      if (!authData.user) throw new Error('Failed to create account')

      const identities = authData.user.identities || []
      if (identities.length === 0) {
        setError('An account with this email already exists. Please sign in instead.')
        setLoading(false)
        return
      }

      const finalizeRes = await fetch('/api/auth/finalize-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: authData.user.id,
          profile: {
            first_name: form.firstName.trim(),
            last_name: form.lastName.trim(),
            company: form.companyName.trim() || null,
            role,
            is_organization_owner: role === 'organizer'
          },
          organization: role === 'organizer' ? {
            companyName: form.companyName.trim(),
            businessType: form.businessType,
            logoUrl: null
          } : null
        })
      })

      if (!finalizeRes.ok) {
        const body = await finalizeRes.json().catch(() => ({}))
        throw new Error(body.error || 'Could not complete signup')
      }

      // For organizer, open Authorize.net to save a card for the 14-day trial.
      if (role === 'organizer' && selectedPackage) {
        const finalizeData = await finalizeRes.json()
        const orgId = finalizeData.organization?.id

        if (orgId) {
          const checkoutRes = await fetch('/api/billing/checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              packageId: selectedPackage,
              organizationId: orgId,
              userId: authData.user.id,
              email: form.email,
              returnTo: 'signup',
            }),
          })

          if (checkoutRes.ok) {
            const checkout = await checkoutRes.json()
            if (checkout.token && checkout.url) {
              redirectToAcceptHosted(checkout)
              return
            }
          }
        }
        router.push(`/verify-email?email=${encodeURIComponent(form.email)}`)
      } else {
        // Attendee — just verify email
        if (authData.session) {
          router.push('/dashboard')
        } else {
          router.push(`/verify-email?email=${encodeURIComponent(form.email)}`)
        }
      }
    } catch (err) {
      console.error('Signup error:', err)
      setError(err.message || 'Could not create your account. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const roleLabel = role === 'attendee' ? 'Attendee' : role === 'organizer' ? 'Organizer' : role === 'volunteer' ? 'Volunteer' : ''

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-primary/5 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">

        {/* Header */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex flex-col items-center group">
            {siteLogo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={siteLogo} alt="Logo" className="w-14 h-14 rounded-2xl object-cover mb-2 shadow-md group-hover:shadow-lg transition-shadow" />
            ) : (
              <div className="w-14 h-14 bg-gradient-to-br from-primary to-primary/80 rounded-2xl flex items-center justify-center text-white text-xl mb-2 shadow-md group-hover:shadow-lg transition-shadow">
                <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" /></svg>
              </div>
            )}
            <span className="text-xl font-bold text-gray-900">At The Roc</span>
          </Link>
          <p className="mt-3 text-sm">
            <Link href="/contact" className="text-gray-500 underline-offset-2 hover:text-primary hover:underline">
              Having Trouble Creating An Account?
            </Link>
          </p>
        </div>

        {/* Step 0 -- Role picker */}
        {step === 0 && (
          <div className="space-y-6">
            <div className="text-center">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">Get started</h1>
              <p className="mt-2 text-gray-500">Choose how you want to use At The Roc</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">

              {/* Attendee card */}
              <button
                type="button"
                onClick={() => pickRole('attendee')}
                className="group relative bg-white rounded-2xl border-2 border-gray-200 hover:border-primary p-6 text-left transition-all duration-200 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-0.5"
              >
                {/* Free badge */}
                <div className="absolute -top-3 left-5">
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 border border-green-200 shadow-sm">
                    FREE
                  </span>
                </div>

                {/* Icon */}
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center mb-4 shadow-lg shadow-blue-500/25 group-hover:shadow-blue-500/40 transition-shadow">
                  <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                  </svg>
                </div>

                <h3 className="text-lg font-bold text-gray-900 mb-1 group-hover:text-primary transition-colors">Attendee</h3>
                <p className="text-sm text-gray-500 mb-4">Discover events, grab tickets, and manage your registrations.</p>

                {/* Features */}
                <ul className="space-y-2">
                  {['Browse & discover events', 'Register with tickets', 'Track your registrations', 'Get event updates'].map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-gray-600">
                      <svg className="w-4 h-4 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                      {f}
                    </li>
                  ))}
                </ul>

                {/* CTA */}
                <div className="mt-5 w-full py-2.5 rounded-xl bg-gray-100 text-center text-sm font-semibold text-gray-700 group-hover:bg-primary group-hover:text-white transition-colors">
                  Sign up free
                </div>
              </button>

              {/* Organizer card */}
              <button
                type="button"
                onClick={() => pickRole('organizer')}
                className="group relative bg-white rounded-2xl border-2 border-gray-200 hover:border-primary p-6 text-left transition-all duration-200 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-0.5"
              >
                {/* Paid badge */}
                <div className="absolute -top-3 left-5">
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700 border border-amber-200 shadow-sm">
                    14-DAY FREE TRIAL
                  </span>
                </div>

                {/* Icon */}
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center mb-4 shadow-lg shadow-primary/25 group-hover:shadow-primary/40 transition-shadow">
                  <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                </div>

                <h3 className="text-lg font-bold text-gray-900 mb-1 group-hover:text-primary transition-colors">Organizer / Business</h3>
                <p className="text-sm text-gray-500 mb-4">Create events, sell tickets, and manage your organization.</p>

                {/* Features */}
                <ul className="space-y-2">
                  {['Create & publish events', 'Sell tickets & track revenue', 'Manage attendees & check-in', 'Discount codes & analytics'].map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-gray-600">
                      <svg className="w-4 h-4 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                      {f}
                    </li>
                  ))}
                </ul>

                {/* CTA */}
                <div className="mt-5 w-full py-2.5 rounded-xl bg-gray-100 text-center text-sm font-semibold text-gray-700 group-hover:bg-primary group-hover:text-white transition-colors">
                  Start free trial
                </div>
              </button>

              {/* Volunteer card */}
              <button
                type="button"
                onClick={() => pickRole('volunteer')}
                className="group relative bg-white rounded-2xl border-2 border-gray-200 hover:border-primary p-6 text-left transition-all duration-200 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-0.5 sm:col-span-2 lg:col-span-1"
              >
                {/* Free badge */}
                <div className="absolute -top-3 left-5">
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 border border-green-200 shadow-sm">
                    FREE
                  </span>
                </div>

                {/* Icon */}
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/25 group-hover:shadow-emerald-500/40 transition-shadow">
                  <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-5.13a4 4 0 11-8 0 4 4 0 018 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>

                <h3 className="text-lg font-bold text-gray-900 mb-1 group-hover:text-primary transition-colors">Volunteer</h3>
                <p className="text-sm text-gray-500 mb-4">Sign up for shifts, view training resources, and help make events happen.</p>

                {/* Features */}
                <ul className="space-y-2">
                  {['Browse open volunteer shifts', 'View assigned duties', 'Access training materials', 'Contribute to events'].map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-gray-600">
                      <svg className="w-4 h-4 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                      {f}
                    </li>
                  ))}
                </ul>

                {/* CTA */}
                <div className="mt-5 w-full py-2.5 rounded-xl bg-gray-100 text-center text-sm font-semibold text-gray-700 group-hover:bg-primary group-hover:text-white transition-colors">
                  Sign up free
                </div>
              </button>
            </div>

            {/* Footer */}
            <p className="text-center text-sm text-gray-500">
              Already have an account?{' '}
              <Link href="/login" className="text-primary font-semibold hover:underline">Sign in</Link>
            </p>
          </div>
        )}

        {/* Step 1 -- Package selection (organizer only) */}
        {step === 1 && (
          <div className="w-full max-w-lg mx-auto space-y-5">
            <div className="text-center">
              <button
                type="button"
                onClick={() => { setStep(0); setRole(null); setSelectedPackage(null); setError('') }}
                className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-primary transition-colors mb-3"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                Back
              </button>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">Choose your plan</h1>
              <p className="mt-2 text-gray-500">All plans include a 14-day free trial. Cancel anytime.</p>
            </div>

            <div className="space-y-3">
              {PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => { setSelectedPackage(pkg.id); setStep(2) }}
                  className={`group w-full text-left rounded-xl border p-5 bg-white transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 ${
                    pkg.highlight
                      ? 'border-2 border-primary shadow-sm'
                      : 'border border-gray-200 hover:border-gray-300'
                  }`}
                >
                  {/* Top row: name + price */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-base font-bold text-gray-900">{pkg.name}</h3>
                      {pkg.highlight && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary text-white">
                          Most popular
                        </span>
                      )}
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <span className="text-xl font-bold text-gray-900">{pkg.priceDisplay}</span>
                      <span className="text-sm text-gray-500">/mo</span>
                    </div>
                  </div>

                  {/* Subtitle */}
                  <p className="mt-1 text-sm text-gray-500">{pkg.users} internal users</p>

                  {/* Feature chips */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {pkg.features.slice(0, 4).map((f) => (
                      <span key={f} className="inline-flex items-center gap-1.5 text-xs text-gray-600 bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-full">
                        <svg className="w-3 h-3 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                        {f}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>

            <p className="text-center text-sm text-gray-500">
              Already have an account?{' '}
              <Link href="/login" className="text-primary font-semibold hover:underline">Sign in</Link>
            </p>
          </div>
        )}

        {/* Step 2 -- Account form */}
        {step === 2 && (
          <div className="space-y-5">
            {/* Back link + title */}
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  if (role === 'organizer') {
                    setStep(1); setError('')
                  } else {
                    setStep(0); setRole(null); setError('')
                  }
                }}
                className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-primary transition-colors mb-3"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                Change selection
              </button>
              <h1 className="text-2xl font-extrabold text-gray-900">
                Create your {roleLabel} account
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                {role === 'attendee'
                  ? 'Fill in your details to start discovering events'
                  : role === 'volunteer'
                  ? 'Fill in your details to start volunteering at events'
                  : 'Set up your organizer profile to start creating events'}
              </p>
            </div>

            {/* Form card */}
            <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-6 sm:p-8">
              {error && (
                <div role="alert" aria-live="assertive" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-start gap-2">
                  <svg className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={(e) => { e.preventDefault(); handleSubmit() }} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="First name" required>
                    <input name="firstName" value={form.firstName} onChange={handleField} required className="input" placeholder="John" />
                  </Field>
                  <Field label="Last name" required>
                    <input name="lastName" value={form.lastName} onChange={handleField} required className="input" placeholder="Doe" />
                  </Field>
                </div>

                <Field label="Email address" required>
                  <input type="email" name="email" value={form.email} onChange={handleField} required className="input" placeholder="you@example.com" />
                </Field>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Password" required hint="8+ chars, one uppercase, one number">
                    <input type="password" name="password" value={form.password} onChange={handleField} required minLength={8} className="input" />
                  </Field>
                  <Field label="Confirm password" required>
                    <input type="password" name="confirmPassword" value={form.confirmPassword} onChange={handleField} required className="input" />
                  </Field>
                </div>

                {/* Organizer fields */}
                {role === 'organizer' && (
                  <div className="pt-4 border-t border-gray-100 space-y-4">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Organization details</p>
                    <Field label="Company / Organization name" required>
                      <input name="companyName" value={form.companyName} onChange={handleField} required className="input" placeholder="Acme Events Inc." />
                    </Field>
                    <Field label="Business category" required>
                      <select name="businessCategory" value={form.businessCategory} onChange={handleField} required className="input">
                        <option value="">Select a category...</option>
                        {BUSINESS_TYPE_GROUPS.map((group) => (
                          <option key={group.label} value={group.label}>{group.label}</option>
                        ))}
                      </select>
                    </Field>

                    {form.businessCategory && (
                      <Field label="Business type" required>
                        <select name="businessType" value={form.businessType} onChange={handleField} required className="input">
                          <option value="">Select your type...</option>
                          {BUSINESS_TYPE_GROUPS.find(g => g.label === form.businessCategory)?.options.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/25 hover:shadow-primary/40 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:shadow-none"
                >
                  {loading ? (
                    <span className="inline-flex items-center gap-2">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                      Creating account...
                    </span>
                  ) : (
                    role === 'organizer' ? 'Start free trial' : 'Create free account'
                  )}
                </button>

                <p className="text-xs text-gray-400 text-center">
                  By signing up you agree to our{' '}
                  <Link href="/terms" className="underline hover:text-gray-600">terms</Link> and{' '}
                  <Link href="/privacy" className="underline hover:text-gray-600">privacy policy</Link>.
                </p>
              </form>

              {/* Google as alternative to form */}
              <div className="mt-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex-1 h-px bg-gray-200"></div>
                  <span className="text-xs text-gray-400 font-medium">or sign up with</span>
                  <div className="flex-1 h-px bg-gray-200"></div>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleSignUp}
                  disabled={socialLoading || loading}
                  className="w-full flex items-center justify-center gap-3 px-4 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {socialLoading ? (
                    <svg className="animate-spin h-4 w-4 text-gray-500" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                  )}
                  Continue with Google
                </button>
              </div>
            </div>

            <p className="text-center text-sm text-gray-500">
              Already have an account?{' '}
              <Link href="/login" className="text-primary font-semibold hover:underline">Sign in</Link>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function Field({ label, required = false, hint, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}{required && <span className="text-red-400"> *</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  )
}
