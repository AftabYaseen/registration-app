'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const CHECKIN_OPTIONS = [
  { value: 'all', label: 'All confirmed attendees' },
  { value: 'checked_in', label: 'Checked-in only' },
  { value: 'not_checked_in', label: 'Not yet checked in' },
]

export default function BroadcastPage() {
  const router = useRouter()
  const [authLoading, setAuthLoading] = useState(true)
  const [events, setEvents] = useState([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [ticketTypes, setTicketTypes] = useState([])

  const [eventId, setEventId] = useState('')
  const [ticketTypeId, setTicketTypeId] = useState('')
  const [checkinFilter, setCheckinFilter] = useState('all')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')

  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const user = await getCurrentUser()
        if (!user) { router.push('/login?redirectTo=/organizer/broadcast'); return }
        const profile = await getUserProfile(user.id)
        if (!profile || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
          router.push('/unauthorized')
          return
        }
      } catch {
        router.push('/login')
        return
      } finally {
        setAuthLoading(false)
      }

      try {
        const res = await fetch('/api/organizer/broadcast', { credentials: 'include' })
        const data = await res.json()
        setEvents(data.events || [])
      } catch {
        // silently ignore — empty list shown
      } finally {
        setEventsLoading(false)
      }
    })()
  }, [router])

  // When event changes, load ticket types for segmentation
  const handleEventChange = useCallback(async (id) => {
    setEventId(id)
    setTicketTypeId('')
    setCheckinFilter('all')
    setTicketTypes([])
    if (!id) return
    try {
      const res = await fetch(`/api/organizer/broadcast?event_id=${id}`, { credentials: 'include' })
      const data = await res.json()
      setTicketTypes(data.ticket_types || [])
    } catch { /* ignore */ }
  }, [])

  const handleSend = async (e) => {
    e.preventDefault()
    if (!eventId) { setError('Please select an event.'); return }
    if (!subject.trim()) { setError('Subject is required.'); return }
    if (!message.trim()) { setError('Message is required.'); return }

    setSending(true)
    setError('')
    setResult(null)

    try {
      const res = await fetch('/api/organizer/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          event_id: eventId,
          subject: subject.trim(),
          message: message.trim(),
          ticket_type_id: ticketTypeId || undefined,
          checkin_filter: checkinFilter !== 'all' ? checkinFilter : undefined,
        })
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to send.')
        return
      }
      setResult(data)
      setSubject('')
      setMessage('')
    } catch {
      setError('Network error — try again.')
    } finally {
      setSending(false)
    }
  }

  const recipientLabel = () => {
    const tt = ticketTypes.find(t => t.id === ticketTypeId)
    const parts = []
    if (tt) parts.push(tt.name + ' ticket holders')
    const ci = CHECKIN_OPTIONS.find(o => o.value === checkinFilter)
    if (ci && checkinFilter !== 'all') parts.push(ci.label.toLowerCase())
    if (parts.length === 0) return 'All confirmed attendees'
    return parts.join(', ')
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Email Attendees</h1>
            <p className="text-gray-600 text-sm mt-1">Send a targeted message to a segment of your event attendees.</p>
          </div>
          <Link href="/dashboard" className="text-sm text-primary hover:text-primary-600">
            ← Dashboard
          </Link>
        </div>

        {result && (
          <div className="card p-5 mb-6 border-l-4 border-green-400 bg-green-50">
            <p className="font-semibold text-green-800 mb-1">Emails sent!</p>
            <p className="text-sm text-green-700">
              {result.sent} email{result.sent !== 1 ? 's' : ''} delivered
              {result.failed > 0 ? `, ${result.failed} failed` : ''}.
              {result.message ? ` ${result.message}` : ''}
            </p>
          </div>
        )}

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        <div className="card p-6">
          <form onSubmit={handleSend} className="space-y-5">
            {/* Event picker */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Event <span className="text-red-500">*</span>
              </label>
              {eventsLoading ? (
                <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                  <LoadingSpinner size="sm" />
                  Loading your events…
                </div>
              ) : events.length === 0 ? (
                <p className="text-sm text-gray-500 py-2">
                  No events found.{' '}
                  <Link href="/organizer/events" className="text-primary hover:text-primary-600">
                    Create one first.
                  </Link>
                </p>
              ) : (
                <select
                  value={eventId}
                  onChange={e => handleEventChange(e.target.value)}
                  className="input w-full"
                  required
                >
                  <option value="">Select an event…</option>
                  {events.map(ev => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                      {ev.start_date ? ` — ${new Date(ev.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Segment filters — shown once an event is selected */}
            {eventId && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-3">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Recipient filters</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Ticket type filter */}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Ticket type</label>
                    <select
                      value={ticketTypeId}
                      onChange={e => setTicketTypeId(e.target.value)}
                      className="input w-full text-sm"
                    >
                      <option value="">All ticket types</option>
                      {ticketTypes.map(tt => (
                        <option key={tt.id} value={tt.id}>{tt.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Check-in status filter */}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Check-in status</label>
                    <select
                      value={checkinFilter}
                      onChange={e => setCheckinFilter(e.target.value)}
                      className="input w-full text-sm"
                    >
                      {CHECKIN_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="text-xs text-gray-500">
                  Recipients: <span className="font-medium text-gray-700">{recipientLabel()}</span>
                </p>
              </div>
            )}

            {/* Subject */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Subject <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="e.g. Important update about the event"
                maxLength={200}
                className="input w-full"
                required
              />
              <p className="text-xs text-gray-400 mt-1 text-right">{subject.length}/200</p>
            </div>

            {/* Message */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Message <span className="text-red-500">*</span>
              </label>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Write your message here…"
                rows={8}
                className="input w-full"
                required
              />
              <p className="text-xs text-gray-400 mt-1">
                Plain text. Line breaks are preserved.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={sending || eventsLoading || events.length === 0}
                className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {sending ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                    Sending…
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    Send email
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => { setSubject(''); setMessage(''); setResult(null); setError('') }}
                className="btn-outline"
                disabled={sending}
              >
                Clear
              </button>
            </div>
          </form>
        </div>

        <div className="mt-6 card p-5 bg-amber-50 border border-amber-200">
          <p className="text-sm font-medium text-amber-800 mb-1">Before you send</p>
          <ul className="text-sm text-amber-700 space-y-1">
            <li>• Emails are sent immediately and cannot be recalled.</li>
            <li>• Only attendees with a <strong>Confirmed</strong> or <strong>Checked In</strong> status are eligible.</li>
            <li>• Ticket type and check-in filters narrow that list further.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
