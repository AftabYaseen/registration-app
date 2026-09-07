'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function EventNetworkPage() {
  const params = useParams()
  const router = useRouter()
  const eventId = params.id

  const [loading, setLoading] = useState(true)
  const [event, setEvent] = useState(null)
  const [attendees, setAttendees] = useState([])
  const [myProfile, setMyProfile] = useState(null)
  const [totalRegistered, setTotalRegistered] = useState(0)
  const [error, setError] = useState('')

  const [bioInput, setBioInput] = useState('')
  const [savingVisibility, setSavingVisibility] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const user = await getCurrentUser()
        if (!user) { router.push(`/login?redirectTo=/events/${eventId}/network`); return }

        const supabase = createClient()
        const { data: ev } = await supabase
          .from('events')
          .select('id, title, start_date')
          .eq('id', eventId)
          .single()
        setEvent(ev)

        const res = await fetch(`/api/events/${eventId}/network`, { credentials: 'include' })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          setError(body.error || 'Could not load networking directory.')
          return
        }
        const data = await res.json()
        setAttendees(data.attendees || [])
        setMyProfile(data.my_profile || null)
        setTotalRegistered(data.total_registered || 0)
        setBioInput(data.my_profile?.networking_bio || '')
      } catch (err) {
        console.error(err)
        setError('Could not load networking directory.')
      } finally {
        setLoading(false)
      }
    })()
  }, [eventId, router])

  const toggleVisibility = async () => {
    if (!myProfile) return
    setSavingVisibility(true)
    try {
      const newVal = !myProfile.networking_visible
      const res = await fetch(`/api/events/${eventId}/network`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ networking_visible: newVal, networking_bio: bioInput })
      })
      const data = await res.json()
      if (res.ok) setMyProfile(p => ({ ...p, networking_visible: data.networking_visible, networking_bio: data.networking_bio }))
    } finally {
      setSavingVisibility(false)
    }
  }

  const saveBio = async () => {
    if (!myProfile) return
    setSavingVisibility(true)
    try {
      const res = await fetch(`/api/events/${eventId}/network`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ networking_visible: myProfile.networking_visible, networking_bio: bioInput })
      })
      const data = await res.json()
      if (res.ok) setMyProfile(p => ({ ...p, networking_bio: data.networking_bio }))
    } finally {
      setSavingVisibility(false)
    }
  }

  const filtered = attendees.filter(a => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      `${a.first_name} ${a.last_name}`.toLowerCase().includes(q) ||
      (a.company || '').toLowerCase().includes(q) ||
      (a.job_title || '').toLowerCase().includes(q)
    )
  })

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <div className="card p-8 text-center max-w-md">
          <p className="text-red-600 font-medium mb-4">{error}</p>
          <Link href={`/events/${eventId}`} className="btn-primary">Back to event</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link href={`/events/${eventId}`} className="text-sm text-primary hover:text-primary-600">
            ← Back to event
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-3">Attendee Directory</h1>
          {event && (
            <p className="text-sm text-gray-500 mt-1">{event.title}</p>
          )}
        </div>

        {/* My visibility card */}
        {myProfile && (
          <div className="card p-5 mb-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-700 mb-1">Your visibility</p>
                <p className="text-xs text-gray-500">
                  {myProfile.networking_visible
                    ? 'You appear in the directory. Other attendees can see your name, company, and bio.'
                    : 'You are hidden from the directory. Enable visibility to connect with other attendees.'}
                </p>
                {myProfile.networking_visible && (
                  <div className="mt-3">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Your networking bio (optional, max 500 chars)</label>
                    <textarea
                      value={bioInput}
                      onChange={e => setBioInput(e.target.value)}
                      rows={2}
                      maxLength={500}
                      placeholder="What are you working on? What do you hope to discuss?"
                      className="input w-full text-sm"
                    />
                    <button
                      onClick={saveBio}
                      disabled={savingVisibility || bioInput === (myProfile.networking_bio || '')}
                      className="mt-2 text-xs btn-outline py-1 disabled:opacity-40"
                    >
                      {savingVisibility ? 'Saving…' : 'Save bio'}
                    </button>
                  </div>
                )}
              </div>
              <button
                onClick={toggleVisibility}
                disabled={savingVisibility}
                className={`shrink-0 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  myProfile.networking_visible
                    ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    : 'bg-primary text-white hover:bg-primary-600'
                }`}
              >
                {savingVisibility ? '…' : myProfile.networking_visible ? 'Hide me' : 'Show me'}
              </button>
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="flex items-center gap-4 mb-5">
          <p className="text-sm text-gray-600">
            <span className="font-semibold text-gray-900">{attendees.length}</span> attendees visible
            <span className="text-gray-400"> · {totalRegistered} total registered</span>
          </p>
          {attendees.length > 0 && (
            <input
              type="text"
              placeholder="Search by name, company, role…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="input text-sm flex-1 max-w-xs"
            />
          )}
        </div>

        {/* Directory */}
        {attendees.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="text-4xl mb-4">🤝</div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No one in the directory yet</h2>
            <p className="text-gray-500 text-sm">
              Enable your visibility above to be the first attendee in the directory.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(a => (
              <div key={a.id} className="card p-5">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm mb-3">
                  {(a.first_name?.[0] || '?').toUpperCase()}{(a.last_name?.[0] || '').toUpperCase()}
                </div>
                <p className="font-semibold text-gray-900 text-sm">{a.first_name} {a.last_name}</p>
                {(a.job_title || a.company) && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {[a.job_title, a.company].filter(Boolean).join(' · ')}
                  </p>
                )}
                {a.networking_bio && (
                  <p className="text-xs text-gray-600 mt-2 line-clamp-3">{a.networking_bio}</p>
                )}
              </div>
            ))}
            {filtered.length === 0 && search && (
              <div className="col-span-full text-center py-8 text-gray-500 text-sm">
                No attendees match &ldquo;{search}&rdquo;
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
