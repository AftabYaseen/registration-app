'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getCurrentUser, getUserProfile, signOut } from '@/lib/auth'
import AttendeeDashboard from '@/components/dashboard/AttendeeDashboard'
import OrganizerDashboard from '@/components/dashboard/OrganizerDashboard'
import AdminDashboard from '@/components/dashboard/AdminDashboard'
import VolunteerDashboard from '@/components/dashboard/VolunteerDashboard'
import SpeakerDashboard from '@/components/dashboard/SpeakerDashboard'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

function PendingApprovalScreen({ profile, status }) {
  const router = useRouter()
  const isRejected = status === 'rejected'

  const handleSignOut = async () => {
    await signOut()
    router.push('/')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 ${isRejected ? 'bg-red-100' : 'bg-yellow-100'}`}>
          {isRejected ? (
            <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-8 h-8 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )}
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {isRejected ? 'Application Not Approved' : 'Application Under Review'}
        </h1>
        <p className="text-gray-500 mb-2">
          Hi {profile.first_name},
        </p>
        <p className="text-gray-600 mb-6">
          {isRejected
            ? 'Unfortunately your organizer application was not approved. Please contact support if you believe this is a mistake.'
            : 'Your organizer account is currently under review. You\'ll be able to create and manage events once an admin approves your account.'}
        </p>

        {profile.approval_notes && isRejected && (
          <div className="bg-red-50 border border-red-100 rounded-lg p-4 mb-6 text-left">
            <p className="text-sm font-medium text-red-800 mb-1">Note from admin:</p>
            <p className="text-sm text-red-700">{profile.approval_notes}</p>
          </div>
        )}

        {!isRejected && (
          <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-6 text-left text-sm text-blue-800">
            <p className="font-medium mb-1">What happens next?</p>
            <ul className="space-y-1 text-blue-700">
              <li>• Our team reviews your application</li>
              <li>• You&apos;ll receive an email once approved</li>
              <li>• You can then start creating events</li>
            </ul>
          </div>
        )}

        <button
          onClick={handleSignOut}
          className="w-full py-2.5 px-4 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    async function loadUserData() {
      try {
        const currentUser = await getCurrentUser()
        if (!currentUser) {
          router.push('/login')
          return
        }

        const userProfile = await getUserProfile(currentUser.id)
        if (!userProfile) {
          router.push('/profile/setup')
          return
        }

        setUser(currentUser)
        setProfile(userProfile)
      } catch (error) {
        console.error('Error loading user data:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }

    loadUserData()
  }, [router])

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    )
  }

  if (!user || !profile) {
    return null
  }

  const renderDashboard = () => {
    switch (profile.role) {
      case 'admin':
      case 'super_admin':
        return <AdminDashboard user={user} profile={profile} />
      case 'organizer':
        if (profile.approval_status === 'rejected') {
          return <PendingApprovalScreen profile={profile} status="rejected" />
        }
        if (profile.approval_status !== 'approved') {
          return <PendingApprovalScreen profile={profile} status="pending" />
        }
        return <OrganizerDashboard user={user} profile={profile} />
      case 'volunteer':
        return <VolunteerDashboard user={user} profile={profile} />
      case 'speaker':
        return <SpeakerDashboard user={user} profile={profile} />
      case 'staff':
        return <AttendeeDashboard user={user} profile={profile} />
      case 'attendee':
      default:
        return <AttendeeDashboard user={user} profile={profile} />
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50">
      <main id="main-content">
        {renderDashboard()}
      </main>
    </div>
  )
}