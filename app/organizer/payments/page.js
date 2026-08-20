'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import DashboardLayout from '@/components/dashboard/DashboardLayout'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const ORGANIZER_NAV = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'My Events', href: '/organizer/events' },
  { label: 'Create Event', href: '/events/create' },
  { label: 'Reports', href: '/organizer/reports' },
  { label: 'Payments', href: '/organizer/payments' },
  { label: 'Check-in', href: '/checkin' },
]

export default function PaymentsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><LoadingSpinner /></div>}>
      <PaymentsContent />
    </Suspense>
  )
}

function PaymentsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const [processorChoice, setProcessorChoice] = useState('stripe')

  const [stripeStatus, setStripeStatus] = useState(null)
  const [stripeLoading, setStripeLoading] = useState(false)
  const [stripeError, setStripeError] = useState('')

  const [authnetStatus, setAuthnetStatus] = useState(null)
  const [authnetLoading, setAuthnetLoading] = useState(false)
  const [authnetError, setAuthnetError] = useState('')
  const [authnetForm, setAuthnetForm] = useState({ api_login_id: '', transaction_key: '' })

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const currentUser = await getCurrentUser()
        if (!currentUser) { router.push('/login'); return }
        const userProfile = await getUserProfile(currentUser.id)
        if (!userProfile || !['organizer', 'admin', 'super_admin'].includes(userProfile.role)) {
          router.push('/unauthorized'); return
        }
        setUser(currentUser)
        setProfile(userProfile)

        const [stripeRes, authnetRes] = await Promise.all([
          fetch('/api/stripe/connect/status', { credentials: 'include' }),
          fetch('/api/authorizenet/status', { credentials: 'include' })
        ])

        if (stripeRes.ok) {
          const data = await stripeRes.json()
          setStripeStatus(data)
          if (data.connected || data.onboarding_complete) setProcessorChoice('stripe')
        }
        if (authnetRes.ok) {
          const data = await authnetRes.json()
          setAuthnetStatus(data)
          if (data.connected) setProcessorChoice('authorizenet')
        }
      } catch (err) {
        setError('Failed to load payment status')
      } finally {
        setLoading(false)
      }
    })()
  }, [router])

  // Handle return from Stripe onboarding
  useEffect(() => {
    const stripeParam = searchParams.get('stripe')
    if (stripeParam === 'return') {
      fetch('/api/stripe/connect/status', { credentials: 'include' })
        .then(r => r.json())
        .then(data => {
          setStripeStatus(data)
          if (data.onboarding_complete) {
            setMessage('Stripe account connected successfully!')
            setTimeout(() => setMessage(''), 5000)
          }
        })
        .catch(() => {})
      router.replace('/organizer/payments', { scroll: false })
    } else if (stripeParam === 'refresh') {
      handleStripeConnect()
      router.replace('/organizer/payments', { scroll: false })
    }
  }, [searchParams])

  const handleStripeConnect = async () => {
    setStripeLoading(true)
    setStripeError('')
    try {
      const res = await fetch('/api/stripe/connect/onboard', { method: 'POST', credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to start Stripe setup')
      if (!data.url) throw new Error('No redirect URL returned from Stripe')
      window.location.href = data.url
    } catch (err) {
      setStripeError(err.message || 'Failed to connect Stripe')
      setStripeLoading(false)
    }
  }

  const handleAuthnetConnect = async () => {
    setAuthnetLoading(true)
    setAuthnetError('')
    try {
      const res = await fetch('/api/authorizenet/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(authnetForm)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to connect')
      setAuthnetStatus({ connected: true, api_login_id_masked: authnetForm.api_login_id.slice(0, 3) + '***' })
      setAuthnetForm({ api_login_id: '', transaction_key: '' })
      setMessage('Authorize.net connected successfully!')
      setTimeout(() => setMessage(''), 5000)
    } catch (err) {
      setAuthnetError(err.message)
    } finally {
      setAuthnetLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  const stripeConnected = stripeStatus?.onboarding_complete
  const stripeStarted = stripeStatus?.connected && !stripeStatus?.onboarding_complete
  const authnetConnected = authnetStatus?.connected

  return (
    <DashboardLayout user={user} profile={profile} navigation={ORGANIZER_NAV}>
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payment Settings</h1>
          <p className="text-gray-500 text-sm mt-1">
            Connect a payment processor to collect ticket revenue directly into your account.
          </p>
        </div>

        {/* Status banner */}
        {message && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-sm text-green-800 font-medium flex items-center gap-2">
            <svg className="w-5 h-5 text-green-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {message}
          </div>
        )}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 font-medium">
            {error}
          </div>
        )}

        {/* At-a-glance status cards */}
        <div className="grid grid-cols-2 gap-4">
          <div className={`rounded-xl border-2 p-4 flex items-center gap-3 ${stripeConnected ? 'border-green-300 bg-green-50' : 'border-gray-200 bg-white'}`}>
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${stripeConnected ? 'bg-green-100' : 'bg-indigo-100'}`}>
              <svg className={`w-5 h-5 ${stripeConnected ? 'text-green-600' : 'text-indigo-500'}`} viewBox="0 0 24 24" fill="currentColor">
                <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.591-7.305z"/>
              </svg>
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-sm">Stripe</p>
              <p className={`text-xs ${stripeConnected ? 'text-green-700' : stripeStarted ? 'text-yellow-600' : 'text-gray-400'}`}>
                {stripeConnected ? 'Connected & active' : stripeStarted ? 'Setup incomplete' : 'Not connected'}
              </p>
            </div>
          </div>

          <div className={`rounded-xl border-2 p-4 flex items-center gap-3 ${authnetConnected ? 'border-green-300 bg-green-50' : 'border-gray-200 bg-white'}`}>
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${authnetConnected ? 'bg-green-100' : 'bg-blue-100'}`}>
              <svg className={`w-5 h-5 ${authnetConnected ? 'text-green-600' : 'text-blue-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-sm">Authorize.net</p>
              <p className={`text-xs ${authnetConnected ? 'text-green-700' : 'text-gray-400'}`}>
                {authnetConnected ? `Connected — ${authnetStatus.api_login_id_masked}` : 'Not connected'}
              </p>
            </div>
          </div>
        </div>

        {/* Processor tabs */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-200">
            <button
              onClick={() => setProcessorChoice('stripe')}
              className={`flex-1 flex items-center justify-center gap-2 py-4 text-sm font-semibold transition-colors ${
                processorChoice === 'stripe'
                  ? 'bg-indigo-50 text-indigo-700 border-b-2 border-indigo-500'
                  : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
              }`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.591-7.305z"/>
              </svg>
              Stripe
              {stripeConnected && <span className="w-2 h-2 bg-green-500 rounded-full" />}
            </button>
            <button
              onClick={() => setProcessorChoice('authorizenet')}
              className={`flex-1 flex items-center justify-center gap-2 py-4 text-sm font-semibold transition-colors ${
                processorChoice === 'authorizenet'
                  ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-500'
                  : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
              }`}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              Authorize.net / Chase
              {authnetConnected && <span className="w-2 h-2 bg-green-500 rounded-full" />}
            </button>
          </div>

          <div className="p-6">
            {/* ── Stripe panel ── */}
            {processorChoice === 'stripe' && (
              <div>
                {stripeConnected ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                        <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Stripe Connected</p>
                        <p className="text-sm text-gray-500">Your events can now collect card payments via Stripe.</p>
                      </div>
                    </div>
                    <button
                      onClick={handleStripeConnect}
                      disabled={stripeLoading}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
                    >
                      {stripeLoading ? 'Loading...' : 'Manage in Stripe'}
                    </button>
                  </div>
                ) : stripeStarted ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-yellow-100 flex items-center justify-center">
                        <svg className="w-6 h-6 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Setup Incomplete</p>
                        <p className="text-sm text-gray-500">Finish your Stripe onboarding to start accepting payments.</p>
                      </div>
                    </div>
                    <button
                      onClick={handleStripeConnect}
                      disabled={stripeLoading}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50"
                    >
                      {stripeLoading ? 'Loading...' : 'Complete Setup'}
                    </button>
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-indigo-100 flex items-center justify-center">
                      <svg className="w-8 h-8 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                      </svg>
                    </div>
                    <h3 className="text-base font-semibold text-gray-900 mb-1">Connect Stripe</h3>
                    <p className="text-sm text-gray-500 mb-6 max-w-sm mx-auto">
                      Accept credit cards. Payouts go directly to your bank — Stripe handles the rest.
                    </p>
                    <button
                      onClick={handleStripeConnect}
                      disabled={stripeLoading}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-md hover:shadow-lg disabled:opacity-50"
                    >
                      {stripeLoading ? 'Connecting...' : (
                        <>
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          Connect Stripe Account
                        </>
                      )}
                    </button>
                  </div>
                )}

                {stripeError && (
                  <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                    {stripeError}
                  </div>
                )}

                <div className="mt-6 pt-4 border-t border-gray-100">
                  <p className="text-xs text-gray-400">
                    Stripe Connect lets you receive payments directly. A 5% platform fee applies per transaction. Stripe charges an additional ~2.9% + 30¢ per card payment.
                  </p>
                </div>
              </div>
            )}

            {/* ── Authorize.net panel ── */}
            {processorChoice === 'authorizenet' && (
              <div>
                {authnetConnected ? (
                  <div>
                    <div className="flex items-center gap-4 mb-5">
                      <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                        <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Authorize.net Connected</p>
                        <p className="text-sm text-gray-500">API Login: {authnetStatus.api_login_id_masked}</p>
                      </div>
                    </div>

                    <p className="text-sm text-gray-600 mb-3">Update credentials:</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="New API Login ID"
                        value={authnetForm.api_login_id}
                        onChange={e => setAuthnetForm(f => ({ ...f, api_login_id: e.target.value }))}
                        className="input text-sm"
                      />
                      <input
                        type="password"
                        placeholder="New Transaction Key"
                        value={authnetForm.transaction_key}
                        onChange={e => setAuthnetForm(f => ({ ...f, transaction_key: e.target.value }))}
                        className="input text-sm"
                      />
                    </div>
                    {authnetForm.api_login_id && authnetForm.transaction_key && (
                      <button
                        onClick={handleAuthnetConnect}
                        disabled={authnetLoading}
                        className="mt-3 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                      >
                        {authnetLoading ? 'Updating...' : 'Update Credentials'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="text-center mb-6">
                      <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-blue-100 flex items-center justify-center">
                        <svg className="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                      </div>
                      <h3 className="text-base font-semibold text-gray-900 mb-1">Connect Authorize.net / Chase</h3>
                      <p className="text-sm text-gray-500 max-w-md mx-auto">
                        Enter your API Login ID and Transaction Key from your Authorize.net merchant account.
                        Find them under <strong>Account → Settings → API Credentials &amp; Keys</strong>.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-lg mx-auto">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">API Login ID</label>
                        <input
                          type="text"
                          placeholder="e.g. 5KP3u95bQpv"
                          value={authnetForm.api_login_id}
                          onChange={e => setAuthnetForm(f => ({ ...f, api_login_id: e.target.value }))}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Transaction Key</label>
                        <input
                          type="password"
                          placeholder="Enter transaction key"
                          value={authnetForm.transaction_key}
                          onChange={e => setAuthnetForm(f => ({ ...f, transaction_key: e.target.value }))}
                          className="input"
                        />
                      </div>
                    </div>

                    <div className="text-center mt-5">
                      <button
                        onClick={handleAuthnetConnect}
                        disabled={authnetLoading || !authnetForm.api_login_id || !authnetForm.transaction_key}
                        className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-md hover:shadow-lg disabled:opacity-50"
                      >
                        {authnetLoading ? 'Verifying...' : 'Connect Authorize.net'}
                      </button>
                    </div>
                  </div>
                )}

                {authnetError && (
                  <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                    {authnetError}
                  </div>
                )}

                <div className="mt-6 pt-4 border-t border-gray-100">
                  <p className="text-xs text-gray-400">
                    Authorize.net is often used with Chase Merchant Services. You manage your own merchant account; this app connects to it via your API credentials.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Help box */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-amber-900 mb-1">Which should I choose?</h3>
          <ul className="text-sm text-amber-800 space-y-1 list-disc list-inside">
            <li><strong>Stripe</strong> — easiest setup, works worldwide, instant onboarding</li>
            <li><strong>Authorize.net / Chase</strong> — use if you already have a Chase merchant account</li>
            <li>Only one processor is active per event — whichever you connect first is used</li>
          </ul>
        </div>
      </div>
    </DashboardLayout>
  )
}
