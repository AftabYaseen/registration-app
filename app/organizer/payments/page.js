'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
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
  { label: 'Billing', href: '/organizer/billing' },
  { label: 'Check-in', href: '/checkin' },
]

export default function PaymentsPage() {
  const router = useRouter()
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const currentUser = await getCurrentUser()
      if (!currentUser) { router.push('/login'); return }
      const userProfile = await getUserProfile(currentUser.id)
      if (!userProfile || !['organizer', 'admin', 'super_admin'].includes(userProfile.role)) {
        router.push('/unauthorized')
        return
      }
      setUser(currentUser)
      setProfile(userProfile)
      setLoading(false)
    })()
  }, [router])

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center"><LoadingSpinner /></div>
  }

  return (
    <DashboardLayout user={user} profile={profile} navigation={ORGANIZER_NAV}>
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
          <p className="text-sm text-gray-500 mt-1">How ticket money and your membership are collected.</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-3">
          <h2 className="font-semibold text-gray-900">Attendee tickets</h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            Paid registrations are charged in USD on At The Roc&apos;s Authorize.net account.
            You do not connect a Stripe or Authorize.net account, and checkout no longer waits on one.
            Free tickets stay free and do not open a payment page.
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-3">
          <h2 className="font-semibold text-gray-900">Your membership</h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            Starter, Growth, Professional, Expanded, and Custom plans are billed monthly on the same
            Authorize.net account. The first checkout saves a card and starts a 14-day trial. The plan
            price is charged when the trial ends, then each month. An extra open-event slot is $15 per month.
          </p>
          <Link href="/organizer/billing" className="inline-block text-sm font-semibold text-primary hover:underline">
            Open billing
          </Link>
        </div>
      </div>
    </DashboardLayout>
  )
}
