'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import { PACKAGES } from '@/lib/stripe/packages'
import { redirectToAcceptHosted } from '@/lib/authorizenet/redirect'

function BillingPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [addingSlot, setAddingSlot] = useState(false)
  const [banner, setBanner] = useState('')

  useEffect(() => {
    if (searchParams.get('slot_added') === '1') setBanner('Extra event slot added. You can open registration for another event.')
    if (searchParams.get('plan') === 'started') setBanner('Your plan is set. The card is saved and the first charge is at the end of the trial.')
    if (searchParams.get('card') === 'updated') setBanner('Card updated.')
    if (searchParams.get('plan_cancelled') === '1') setBanner('Plan checkout was cancelled. Your current access is unchanged.')
    load()
  }, [])

  const load = async () => {
    try {
      const res = await fetch('/api/organizer/billing', { credentials: 'include' })
      if (res.status === 401) { router.push('/login'); return }
      if (res.status === 403) { router.push('/dashboard'); return }
      if (!res.ok) throw new Error('Failed to load billing info')
      setData(await res.json())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAddSlot = async () => {
    setAddingSlot(true)
    setError('')
    try {
      const res = await fetch('/api/billing/add-event-slot', { method: 'POST', credentials: 'include' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Failed to add a slot')
      setBanner(body.charged
        ? 'Extra event slot added and $15.00 was charged to the card on file.'
        : 'Extra event slot added. It will be included in the first plan charge.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setAddingSlot(false)
    }
  }

  const handlePlan = async (packageId) => {
    setError('')
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId, returnTo: 'billing' }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not start plan checkout')
      if (body.changed) {
        setBanner(`Plan updated to ${body.plan}. The new price is used on the next renewal.`)
        await load()
        return
      }
      redirectToAcceptHosted(body)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleUpdateCard = async () => {
    setError('')
    try {
      const res = await fetch('/api/billing/card', { method: 'POST', credentials: 'include' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not open the card page')
      redirectToAcceptHosted(body)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleCancel = async () => {
    if (!window.confirm('Cancel at the end of the current period? You will not be charged again.')) return
    setError('')
    try {
      const res = await fetch('/api/billing/cancel', { method: 'POST', credentials: 'include' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not cancel')
      setBanner('The plan will not renew. Access stays in place until the period ends.')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  const usedPct = data ? Math.min(100, Math.round((data.activeCount / data.totalSlots) * 100)) : 0
  const atLimit = data && data.activeCount >= data.totalSlots

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
              <Link href="/dashboard" className="hover:text-primary">Dashboard</Link>
              <span>/</span>
              <span className="text-gray-700">Billing</span>
            </div>
            <h1 className="text-xl font-bold text-gray-900">Billing &amp; Event Slots</h1>
          </div>
          <Link href="/organizer/reports" className="text-sm text-gray-500 hover:text-gray-700">&larr; Reports</Link>
        </div>
      </header>

      <main id="main-content" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {banner && (
          <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-xl text-sm font-medium">
            {banner}
          </div>
        )}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
        )}

        {data && (
          <>
            {/* Plan summary */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">Current Plan</p>
                  <p className="text-2xl font-bold text-gray-900 capitalize">{data.plan}</p>
                  <p className="text-sm text-gray-500 mt-1">
                    Status: <span className={`font-medium ${
                      data.status === 'active' || data.status === 'trialing' ? 'text-green-600' : 'text-red-600'
                    }`}>{data.status}</span>
                    {data.trialEndsAt && data.status === 'trialing' && (
                      <span className="ml-2 text-amber-600">· Trial ends {new Date(data.trialEndsAt).toLocaleDateString()}</span>
                    )}
                    {data.cancelAtPeriodEnd && (
                      <span className="ml-2 text-amber-600">· Cancels at period end</span>
                    )}
                  </p>
                  {data.billingSource === 'authorize_net' && (
                    <p className="text-sm text-gray-500 mt-1">
                      Card on file: {data.cardLast4 ? `•••• ${data.cardLast4}` : 'none yet'}
                    </p>
                  )}
                </div>
                <div className="flex gap-3">
                  {data.hasCard && (
                    <button type="button" onClick={handleUpdateCard} className="text-sm font-semibold text-primary hover:underline">
                      Update card
                    </button>
                  )}
                  {data.billingSource === 'authorize_net' && !data.cancelAtPeriodEnd && (
                    <button type="button" onClick={handleCancel} className="text-sm font-semibold text-gray-500 hover:underline">
                      Cancel renewal
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {PACKAGES.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => handlePlan(pkg.id)}
                    className={`text-left rounded-xl border p-3 hover:border-primary ${data.plan === pkg.id ? 'border-primary bg-primary/5' : 'border-gray-200'}`}
                  >
                    <p className="font-semibold text-gray-900">{pkg.name}</p>
                    <p className="text-sm text-gray-500">{pkg.priceDisplay}/mo · 14-day trial on the first card</p>
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-3">
                The first checkout saves a card and starts a 14-day trial. The plan price is charged when the trial ends, then monthly. Custom is $199 per month.
              </p>
            </div>

            {/* Active event slots */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-gray-900">Active Event Slots</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Events with registration open count against your slot limit.
                    Draft, completed, and cancelled events are free.
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className={`text-3xl font-bold ${atLimit ? 'text-red-600' : 'text-gray-900'}`}>
                    {data.activeCount} <span className="text-base font-medium text-gray-400">/ {data.totalSlots}</span>
                  </p>
                  <p className="text-xs text-gray-400">slots used</p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${atLimit ? 'bg-red-500' : usedPct >= 75 ? 'bg-amber-500' : 'bg-green-500'}`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>

              {/* Slot breakdown */}
              <div className="grid grid-cols-3 gap-4 text-center text-sm">
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xl font-bold text-gray-900">{data.includedSlots}</p>
                  <p className="text-gray-500 text-xs mt-0.5">Included in plan</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xl font-bold text-gray-900">{data.purchasedSlots}</p>
                  <p className="text-gray-500 text-xs mt-0.5">Purchased add-ons</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xl font-bold text-gray-900">{data.totalSlots - data.activeCount}</p>
                  <p className="text-gray-500 text-xs mt-0.5">Available</p>
                </div>
              </div>

              {/* Add slot CTA */}
              <div className={`rounded-xl p-4 flex items-center justify-between gap-4 flex-wrap ${atLimit ? 'bg-red-50 border border-red-200' : 'bg-gray-50 border border-gray-200'}`}>
                <div>
                  <p className={`text-sm font-semibold ${atLimit ? 'text-red-700' : 'text-gray-700'}`}>
                    {atLimit ? 'You\'ve reached your limit — add a slot to open more events' : 'Need more active events at the same time?'}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">Each extra slot is $15/month and lets you run one more event concurrently.</p>
                </div>
                <button
                  onClick={handleAddSlot}
                  disabled={addingSlot}
                  className="flex-shrink-0 px-4 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {addingSlot ? 'Redirecting…' : '+ Add Event Slot — $15/mo'}
                </button>
              </div>
            </div>

            {/* Currently active events */}
            {data.activeEvents.length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100">
                  <h2 className="font-bold text-gray-900">Currently Active Events</h2>
                  <p className="text-xs text-gray-500 mt-0.5">These events have registration open and are using your slots.</p>
                </div>
                <ul className="divide-y divide-gray-100">
                  {data.activeEvents.map(ev => (
                    <li key={ev.id} className="px-6 py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-gray-900">{ev.title}</p>
                        {ev.start_date && (
                          <p className="text-xs text-gray-500">{new Date(ev.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                          Registration Open
                        </span>
                        <Link href={`/events/${ev.id}/edit`} className="text-xs text-primary font-semibold hover:underline">
                          Manage
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}

export default function OrganizerBillingPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    }>
      <BillingPageInner />
    </Suspense>
  )
}
