'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function EmailAttendeesPage() {
  const params = useParams()
  const router = useRouter()

  const [pageLoading, setPageLoading] = useState(true)
  const [event, setEvent] = useState(null)
  const [attendeeCount, setAttendeeCount] = useState(null)
  const [authError, setAuthError] = useState(null)

  const [subject, setSubject] = useState('')
  const [body, setBody]     = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult]   = useState(null) // { sent, failed, total } | { error }
  const [fieldError, setFieldError] = useState('')

  useEffect(() => {
    loadContext()
  }, [params.id])

  const loadContext = async () => {
    try {
      const user = await getCurrentUser()
      if (!user) { router.push('/login'); return }

      const supabase = createClient()

      const [{ data: ev }, { count }] = await Promise.all([
        supabase
          .from('events')
          .select('id, title, created_by')
          .eq('id', params.id)
          .single(),
        supabase
          .from('registrations')
          .select('id', { count: 'exact', head: true })
          .eq('event_id', params.id)
          .in('status', ['confirmed', 'checked_in']),
      ])

      if (!ev) { setAuthError('Event not found.'); return }
      if (ev.created_by !== user.id) { setAuthError('You do not own this event.'); return }

      setEvent(ev)
      setAttendeeCount(count || 0)
    } catch (err) {
      console.error(err)
      setAuthError('Could not load event.')
    } finally {
      setPageLoading(false)
    }
  }

  const handleSend = async (e) => {
    e.preventDefault()
    setFieldError('')
    setResult(null)

    if (!subject.trim()) { setFieldError('Subject is required.'); return }
    if (!body.trim())    { setFieldError('Message body is required.'); return }
    if (subject.length > 200) { setFieldError('Subject must be 200 characters or fewer.'); return }

    if (!confirm(`Send this email to ${attendeeCount} confirmed attendee${attendeeCount === 1 ? '' : 's'}?`)) return

    setSending(true)
    try {
      const res = await fetch(`/api/events/${params.id}/email`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: subject.trim(), body: body.trim() }),
      })
      const data = await res.json()
      if (!res.ok) {
        setResult({ error: data.error || 'Send failed.' })
      } else {
        setResult(data)
        // Clear form on full success
        if (!data.failed || data.failed === 0) {
          setSubject('')
          setBody('')
        }
      }
    } catch (err) {
      setResult({ error: err.message || 'Network error.' })
    } finally {
      setSending(false)
    }
  }

  // ── Loading / auth guards ──────────────────────────────────────────────────

  if (pageLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (authError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <div className="card p-8 text-center max-w-md">
          <p className="text-red-600 font-medium mb-4">{authError}</p>
          <button onClick={() => router.back()} className="btn-outline">Go back</button>
        </div>
      </div>
    )
  }

  // ── Page ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50">
      <header className="bg-white shadow-sm border-b border-green-100">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="text-gray-500 hover:text-gray-700 text-sm"
          >
            ← Back
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Email Attendees</h1>
            <p className="text-sm text-gray-500">{event?.title}</p>
          </div>
        </div>
      </header>

      <main id="main-content" className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* Recipient summary */}
        <div className="bg-white border border-green-100 rounded-xl p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <div>
            <p className="font-semibold text-gray-900">
              {attendeeCount === 0
                ? 'No confirmed attendees yet'
                : `${attendeeCount} confirmed attendee${attendeeCount === 1 ? '' : 's'}`}
            </p>
            <p className="text-sm text-gray-500">
              {attendeeCount === 0
                ? 'Emails will send once people register.'
                : 'This email will go to everyone with a confirmed or checked-in registration.'}
            </p>
          </div>
        </div>

        {/* Result banner */}
        {result && (
          <div className={`rounded-xl p-4 border ${result.error ? 'bg-red-50 border-red-200' : result.failed > 0 ? 'bg-yellow-50 border-yellow-200' : 'bg-green-50 border-green-200'}`}>
            {result.error ? (
              <p className="text-red-700 font-medium">{result.error}</p>
            ) : (
              <>
                <p className={`font-semibold ${result.failed > 0 ? 'text-yellow-800' : 'text-green-800'}`}>
                  {result.sent} email{result.sent === 1 ? '' : 's'} sent successfully
                  {result.failed > 0 && ` · ${result.failed} failed`}
                </p>
                {result.failed > 0 && (
                  <p className="text-sm text-yellow-700 mt-1">
                    Some addresses may be invalid. The others were delivered.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Compose form */}
        <form onSubmit={handleSend} className="bg-white border border-green-100 rounded-xl overflow-hidden">
          <div className="p-6 space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Subject <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={e => { setSubject(e.target.value); setFieldError('') }}
                placeholder="Important update about your registration"
                maxLength={200}
                className="input w-full"
                disabled={sending}
              />
              <p className="text-xs text-gray-400 mt-1 text-right">{subject.length}/200</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Message <span className="text-red-500">*</span>
              </label>
              <textarea
                value={body}
                onChange={e => { setBody(e.target.value); setFieldError('') }}
                placeholder="Hi everyone,&#10;&#10;Just a quick note about the upcoming event..."
                rows={12}
                className="input w-full resize-y"
                disabled={sending}
              />
              <p className="text-xs text-gray-500 mt-1">
                Plain text. Line breaks are preserved. HTML is not supported.
              </p>
            </div>

            {fieldError && (
              <p className="text-sm text-red-600">{fieldError}</p>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-4">
            <p className="text-xs text-gray-500">
              Recipients will see your message wrapped in At The Roc branding.
              They cannot reply to this email directly.
            </p>
            <button
              type="submit"
              disabled={sending || attendeeCount === 0}
              className="btn-primary flex items-center gap-2 flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sending ? (
                <>
                  <LoadingSpinner size="sm" />
                  Sending…
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                  Send to {attendeeCount} attendee{attendeeCount === 1 ? '' : 's'}
                </>
              )}
            </button>
          </div>
        </form>

      </main>
    </div>
  )
}
