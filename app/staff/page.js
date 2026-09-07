'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function StaffPortalPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [assignments, setAssignments] = useState([])
  const [duties, setDuties] = useState([])
  const [resources, setResources] = useState([])
  const [openShifts, setOpenShifts] = useState([])
  const [claimingId, setClaimingId] = useState(null)
  const [error, setError] = useState('')

  async function loadShifts() {
    const res = await fetch('/api/staff/shifts', { credentials: 'include' })
    if (res.ok) {
      const { shifts } = await res.json()
      setOpenShifts(shifts || [])
    }
  }

  async function handleClaim(shiftId) {
    setClaimingId(shiftId)
    const res = await fetch('/api/staff/shifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ shift_id: shiftId }),
    })
    await loadShifts()
    setClaimingId(null)
    if (!res.ok) {
      const { error: msg } = await res.json().catch(() => ({}))
      setError(msg || 'Could not claim shift')
    }
  }

  async function handleUnclaim(shiftId) {
    setClaimingId(shiftId)
    await fetch(`/api/staff/shifts?shift_id=${shiftId}`, { method: 'DELETE', credentials: 'include' })
    await loadShifts()
    setClaimingId(null)
  }

  useEffect(() => {
    (async () => {
      try {
        const user = await getCurrentUser()
        if (!user) {
          router.push('/login?redirectTo=/staff')
          return
        }
        const profile = await getUserProfile(user.id)
        if (!profile || !['staff', 'volunteer', 'admin', 'super_admin'].includes(profile.role)) {
          router.push('/unauthorized')
          return
        }
        const [res, dutiesRes, resourcesRes, shiftsRes] = await Promise.all([
          fetch('/api/staff/me', { credentials: 'include' }),
          fetch('/api/staff/duties', { credentials: 'include' }),
          fetch('/api/staff/resources', { credentials: 'include' }),
          fetch('/api/staff/shifts', { credentials: 'include' }),
        ])
        const body = await res.json()
        if (!res.ok) {
          setError(body.error || 'Could not load assignments')
        } else {
          setAssignments(body.assignments || [])
        }
        if (dutiesRes.ok) {
          const dutiesData = await dutiesRes.json()
          setDuties(dutiesData.duties || [])
        }
        if (resourcesRes.ok) {
          const resourcesData = await resourcesRes.json()
          setResources(resourcesData.resources || [])
        }
        if (shiftsRes.ok) {
          const { shifts } = await shiftsRes.json()
          setOpenShifts(shifts || [])
        }
      } catch (err) {
        console.error(err)
        setError('Could not load staff data.')
      } finally {
        setLoading(false)
      }
    })()
  }, [router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Staff Portal</h1>
            <p className="text-gray-600 text-sm">Your event assignments and check-in shortcuts.</p>
          </div>
          <Link href="/dashboard" className="text-sm text-primary hover:text-primary-600">
            ← Dashboard
          </Link>
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Training resources from organizers */}
        {resources.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Training & Resources</h2>
            <div className="space-y-2">
              {resources.map(r => {
                const typeIcons = { document: '📄', video: '🎬', link: '🔗', note: '📝', policy: '📋', schedule: '📅' }
                const icon = typeIcons[r.resource_type] || '📄'
                return (
                  <div key={r.id} className="card p-4 flex items-start gap-3">
                    <span className="text-lg flex-shrink-0">{icon}</span>
                    <div className="flex-1 min-w-0">
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:underline">
                          {r.title}
                        </a>
                      ) : (
                        <p className="text-sm font-medium text-gray-900">{r.title}</p>
                      )}
                      {r.description && <p className="text-xs text-gray-500 mt-0.5 whitespace-pre-wrap">{r.description}</p>}
                      {r.event && <p className="text-xs text-gray-400 mt-0.5">{r.event.title}</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Duty assignments from organizers */}
        {duties.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Your Assigned Duties</h2>
            <div className="space-y-3">
              {duties.map(d => (
                <div key={d.id} className="card p-4 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 text-sm">{d.duty_name}</p>
                    {d.event && (
                      <p className="text-xs text-gray-500 mt-0.5">{d.event.title}</p>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1.5">
                      {(d.shift_start || d.shift_end) && (
                        <p className="text-xs text-gray-600">
                          🕐 {d.shift_start ? new Date(d.shift_start).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'TBD'}
                          {' → '}
                          {d.shift_end ? new Date(d.shift_end).toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'TBD'}
                        </p>
                      )}
                      {d.location && <p className="text-xs text-gray-600">📍 {d.location}</p>}
                      {d.notes && <p className="text-xs text-gray-400 italic">{d.notes}</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Open shifts staff can sign up for */}
        {openShifts.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Available Shifts — Sign Up</h2>
            <div className="space-y-3">
              {openShifts.map(shift => {
                const isClaiming = claimingId === shift.id
                const hasClaimed = !!shift.my_claim
                return (
                  <div key={shift.id} className={`card p-4 flex items-start gap-4 ${hasClaimed ? 'border-primary/40 bg-primary/5' : ''}`}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        <span className="font-semibold text-gray-900 text-sm">{shift.shift_name}</span>
                        {shift.events?.title && (
                          <span className="text-xs text-gray-400">{shift.events.title}</span>
                        )}
                        <span className={`text-xs font-medium px-1.5 py-0.5 rounded border ${
                          shift.is_full && !hasClaimed
                            ? 'bg-red-50 text-red-600 border-red-200'
                            : 'bg-gray-100 text-gray-600 border-gray-200'
                        }`}>
                          {shift.claimed_count}/{shift.max_volunteers} filled
                        </span>
                        {hasClaimed && (
                          <span className="text-xs font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20">
                            You&apos;re signed up ✓
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-0.5">
                        {shift.shift_start && (
                          <span>🕐 {new Date(shift.shift_start).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        )}
                        {shift.location && <span>📍 {shift.location}</span>}
                        {shift.notes && <span className="italic text-gray-400">{shift.notes}</span>}
                      </div>
                    </div>
                    <div className="flex-shrink-0">
                      {hasClaimed ? (
                        <button
                          onClick={() => handleUnclaim(shift.id)}
                          disabled={isClaiming}
                          className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
                        >
                          {isClaiming ? '…' : 'Withdraw'}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleClaim(shift.id)}
                          disabled={isClaiming || shift.is_full}
                          className="text-xs px-3 py-1.5 bg-primary text-white font-semibold rounded-lg hover:bg-primary-600 transition-colors disabled:opacity-40"
                        >
                          {isClaiming ? '…' : shift.is_full ? 'Full' : 'Sign Up'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {assignments.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-5.13a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No assignments yet</h3>
            <p className="text-gray-600">
              You&apos;ll see your shifts here when an organizer schedules you for an event.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {assignments.map((a) => (
              <div key={a.id} className="card p-6">
                <div className="flex flex-col md:flex-row md:items-start md:justify-between mb-4">
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">
                      {a.event?.title || 'Untitled Event'}
                    </h2>
                    {a.event?.start_date && (
                      <p className="text-sm text-gray-600">
                        {new Date(a.event.start_date).toLocaleDateString('en-US', {
                          weekday: 'short',
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}
                        {a.event.venue_city && ` · ${a.event.venue_city}`}
                        {a.event.is_virtual && ' · Virtual'}
                      </p>
                    )}
                  </div>
                  <span className={`mt-2 md:mt-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    a.status === 'confirmed' ? 'bg-green-100 text-green-800' :
                    a.status === 'declined' ? 'bg-red-100 text-red-800' :
                    'bg-yellow-100 text-yellow-800'
                  }`}>
                    {a.status || 'assigned'}
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm mb-4">
                  <Field label="Role" value={a.role} />
                  <Field label="Department" value={a.department} />
                  <Field
                    label="Shift starts"
                    value={a.shift_start ? new Date(a.shift_start).toLocaleString() : null}
                  />
                  <Field
                    label="Shift ends"
                    value={a.shift_end ? new Date(a.shift_end).toLocaleString() : null}
                  />
                  <Field label="Location" value={a.location} />
                  <Field label="Contact" value={a.contact_number} />
                </dl>

                {Array.isArray(a.responsibilities) && a.responsibilities.length > 0 && (
                  <div className="mb-4">
                    <p className="text-sm font-medium text-gray-700 mb-2">Responsibilities</p>
                    <ul className="text-sm text-gray-700 list-disc list-inside space-y-1">
                      {a.responsibilities.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                )}

                {a.notes && (
                  <div className="mb-4">
                    <p className="text-sm font-medium text-gray-700 mb-1">Notes</p>
                    <p className="text-sm text-gray-700 whitespace-pre-wrap">{a.notes}</p>
                  </div>
                )}

                <div className="pt-3 border-t border-gray-200 flex flex-wrap gap-3">
                  <Link href="/checkin" className="btn-primary text-sm">
                    Go to Check-in
                  </Link>
                  {a.event?.id && (
                    <Link
                      href={`/events/${a.event.id}`}
                      className="btn-outline text-sm"
                    >
                      View event
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Field({ label, value }) {
  return (
    <div>
      <dt className="text-gray-500">{label}</dt>
      <dd className={value ? 'text-gray-900' : 'text-gray-400 italic'}>
        {value || 'Not set'}
      </dd>
    </div>
  )
}
