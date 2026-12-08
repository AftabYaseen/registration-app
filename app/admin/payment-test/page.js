'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import DashboardLayout from '@/components/dashboard/DashboardLayout'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import { redirectToAcceptHosted } from '@/lib/authorizenet/redirect'

const NAV = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Users', href: '/admin/users' },
  { label: 'Organizers', href: '/admin/organizers' },
  { label: 'Admins', href: '/admin/admins' },
  { label: 'Attendees', href: '/admin/attendees' },
  { label: 'Events', href: '/events' },
  { label: 'Payment test', href: '/admin/payment-test' },
  { label: 'Reports', href: '/admin/reports' },
]

function canVoid(row) {
  if (!row.authnet_transaction_id || row.voided_at) return false
  if (row.status !== 'approved' && row.status !== 'held') return false
  const settled = ['settledSuccessfully', 'refundSettledSuccessfully', 'refundPendingSettlement', 'voided']
  if (row.transaction_status && settled.includes(row.transaction_status)) return false
  return true
}

function PaymentTestInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [charging, setCharging] = useState(false)
  const [voiding, setVoiding] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/payment-test', { credentials: 'include' })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || 'Could not load test charges')
    setData(body)
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      const current = await getCurrentUser()
      if (!current) { router.push('/login'); return }
      const userProfile = await getUserProfile(current.id)
      if (!userProfile || !['admin', 'super_admin'].includes(userProfile.role)) {
        router.push('/unauthorized')
        return
      }
      if (!active) return
      setUser(current)
      setProfile(userProfile)
      try {
        await load()
      } catch (err) {
        setError(err.message)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [load, router])

  useEffect(() => {
    if (searchParams.get('cancelled') === '1') setMessage('The test payment was cancelled. Nothing was charged.')
  }, [searchParams])

  const charge = async () => {
    setCharging(true)
    setError('')
    try {
      const res = await fetch('/api/admin/payment-test', { method: 'POST', credentials: 'include' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not start the test charge')
      redirectToAcceptHosted(body)
    } catch (err) {
      setError(err.message)
      setCharging(false)
    }
  }

  const voidCharge = async (id) => {
    setVoiding(id)
    setError('')
    setMessage('')
    try {
      const res = await fetch('/api/admin/payment-test/void', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not void the charge')
      setMessage(body.message || 'Voided.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setVoiding('')
    }
  }

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center"><LoadingSpinner /></div>
  }

  const live = data?.environment === 'production'

  return (
    <DashboardLayout user={user} profile={profile} navigation={NAV}>
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Test payment</h1>
          <p className="text-sm text-gray-500 mt-1">
            Charge $1.00 on the {live ? 'live' : 'sandbox'} Authorize.net account, then void it the same day, before the batch settles.
          </p>
        </div>

        <div className={`rounded-xl border px-4 py-3 text-sm ${live ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-blue-50 border-blue-200 text-blue-900'}`}>
          {live
            ? `This uses the production account. Invoice numbers start with ROC-TEST- and the description is "${data?.description}". Each admin can run ${data?.hourlyLimit || 5} tests per hour. Card details stay on Authorize.net's page.`
            : `Sandbox is selected. This $1.00 charge does not move real money. Each admin can run ${data?.hourlyLimit || 5} tests per hour.`}
        </div>

        {message && <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{message}</div>}
        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="bg-white border border-gray-200 rounded-2xl p-6">
          <h2 className="font-semibold text-gray-900">New test charge</h2>
          <p className="text-sm text-gray-500 mt-1 mb-4">
            You will enter the card on Authorize.net&apos;s secure page. This app only receives the result.
          </p>
          <button
            type="button"
            onClick={charge}
            disabled={charging || !data?.configured}
            className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold disabled:opacity-50"
          >
            {charging ? 'Opening Authorize.net…' : 'Charge $1.00'}
          </button>
          {!data?.configured && (
            <p className="text-sm text-amber-700 mt-3">AUTHORIZE_NET_API_LOGIN_ID and AUTHORIZE_NET_TRANSACTION_KEY are not set.</p>
          )}
        </section>

        <section className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Recent test charges</h2>
          </div>
          {data?.tests?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">When</th>
                    <th className="px-4 py-2 font-medium">Invoice</th>
                    <th className="px-4 py-2 font-medium">Result</th>
                    <th className="px-4 py-2 font-medium">Transaction</th>
                    <th className="px-4 py-2 font-medium">Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.tests.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 whitespace-nowrap">{new Date(row.created_at).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs">{row.invoice_number}</div>
                        <div className="text-xs text-gray-400">{row.description}</div>
                      </td>
                      <td className="px-4 py-3 capitalize">{row.status}</td>
                      <td className="px-4 py-3 font-mono text-xs">{row.authnet_transaction_id || '—'}</td>
                      <td className="px-4 py-3">
                        <div>{row.transaction_status || row.response_message || '—'}</div>
                        {canVoid(row) && (
                          <button
                            type="button"
                            onClick={() => voidCharge(row.id)}
                            disabled={voiding === row.id}
                            className="mt-2 px-3 py-1 text-xs font-semibold rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50"
                          >
                            {voiding === row.id ? 'Voiding…' : 'Void'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-6 py-8 text-sm text-gray-500">No test charges yet.</p>
          )}
        </section>
      </div>
    </DashboardLayout>
  )
}

export default function PaymentTestPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><LoadingSpinner /></div>}>
      <PaymentTestInner />
    </Suspense>
  )
}
