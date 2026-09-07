'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function SessionAttendancePage() {
  const params = useParams()
  const router = useRouter()
  const { id: eventId, sessionId } = params

  const [loading, setLoading] = useState(true)
  const [sessionData, setSessionData] = useState(null)
  const [attendance, setAttendance] = useState([])
  const [error, setError] = useState('')

  const [checkingIn, setCheckingIn] = useState(false)
  const [targetEmail, setTargetEmail] = useState('')
  const [ciError, setCiError] = useState('')
  const [ciSuccess, setCiSuccess] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const user = await getCurrentUser()
        if (!user) { router.push('/login'); return }
        const profile = await getUserProfile(user.id)
        if (!profile || !['organizer', 'admin', 'super_admin', 'staff'].includes(profile.role)) {
          router.push('/unauthorized')
          return
        }
        await loadAttendance()
      } catch {
        setError('Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [eventId, sessionId, router])

  const loadAttendance = async () => {
    const res = await fetch(`/api/events/${eventId}/sessions/${sessionId}/checkin`, { credentials: 'include' })
    if (!res.ok) { const d = await res.json(); setError(d.error || 'Could not load'); return }
    const data = await res.json()
    setSessionData(data.session)
    setAttendance(data.attendance || [])
  }

  const handleCheckIn = async (e) => {
    e.preventDefault()
    if (!targetEmail.trim()) { setCiError('Enter an email address.'); return }
    setCheckingIn(true)
    setCiError('')
    setCiSuccess('')

    try {
      // Resolve email to user_id via a small lookup
      const lookupRes = await fetch(`/api/events/${eventId}/sessions/${sessionId}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: targetEmail.trim().toLowerCase() })
      })
      const data = await lookupRes.json()
      if (!lookupRes.ok) { setCiError(data.error || 'Check-in failed'); return }
      setCiSuccess(`Checked in!`)
      setTargetEmail('')
      await loadAttendance()
    } finally {
      setCheckingIn(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link href={`/organizer/events/${eventId}/schedule`} className="text-sm text-primary hover:text-primary-600">
            ← Schedule
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-3">
            {sessionData?.title || 'Session'} — Attendance
          </h1>
          {sessionData?.capacity && (
            <p className="text-sm text-gray-500 mt-1">
              {attendance.length} / {sessionData.capacity} checked in
            </p>
          )}
          {!sessionData?.capacity && (
            <p className="text-sm text-gray-500 mt-1">{attendance.length} checked in</p>
          )}
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Manual check-in by email */}
        <div className="card p-5 mb-6">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Check in by email</h2>
          <form onSubmit={handleCheckIn} className="flex gap-2">
            <input
              type="email"
              value={targetEmail}
              onChange={e => setTargetEmail(e.target.value)}
              placeholder="attendee@example.com"
              className="input flex-1 text-sm"
            />
            <button type="submit" disabled={checkingIn} className="btn-primary text-sm disabled:opacity-50">
              {checkingIn ? '…' : 'Check in'}
            </button>
          </form>
          {ciError && <p className="text-xs text-red-600 mt-2">{ciError}</p>}
          {ciSuccess && <p className="text-xs text-green-600 mt-2">{ciSuccess}</p>}
        </div>

        {/* Attendance list */}
        {attendance.length === 0 ? (
          <div className="card p-10 text-center">
            <p className="text-gray-500 text-sm">No one checked in to this session yet.</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Attendees</p>
            </div>
            <div className="divide-y divide-gray-100">
              {attendance.map(a => (
                <div key={a.id} className="px-5 py-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                    {(a.user?.first_name?.[0] || '?').toUpperCase()}{(a.user?.last_name?.[0] || '').toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {a.user ? `${a.user.first_name} ${a.user.last_name}` : a.user_id}
                    </p>
                    {a.user?.email && <p className="text-xs text-gray-500 truncate">{a.user.email}</p>}
                  </div>
                  <p className="text-xs text-gray-400 shrink-0">
                    {new Date(a.checked_in_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
