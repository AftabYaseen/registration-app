'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const STARS = [1, 2, 3, 4, 5]
const STAR_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

export default function EventSurveyPage() {
  const params = useParams()
  const router = useRouter()
  const eventId = params.id

  const [loading, setLoading] = useState(true)
  const [event, setEvent] = useState(null)
  const [eligible, setEligible] = useState(false)
  const [existing, setExisting] = useState(null)
  const [aggregate, setAggregate] = useState(null)
  const [isOrganizer, setIsOrganizer] = useState(false)
  const [error, setError] = useState('')

  // Form state
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [enjoyed, setEnjoyed] = useState('')
  const [improve, setImprove] = useState('')
  const [attendAgain, setAttendAgain] = useState(null)

  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    ;(async () => {
      try {
        const user = await getCurrentUser()
        if (!user) { router.push(`/login?redirectTo=/events/${eventId}/survey`); return }

        const supabase = createClient()
        const { data: ev } = await supabase
          .from('events')
          .select('id, title, start_date, end_date')
          .eq('id', eventId)
          .single()
        setEvent(ev)

        const res = await fetch(`/api/events/${eventId}/survey`, { credentials: 'include' })
        const data = await res.json()

        setEligible(data.eligible)
        setIsOrganizer(data.is_organizer)
        setAggregate(data.aggregate)

        if (data.own_response) {
          setExisting(data.own_response)
          setRating(data.own_response.overall_rating || 0)
          setEnjoyed(data.own_response.enjoyed || '')
          setImprove(data.own_response.improve || '')
          setAttendAgain(data.own_response.attend_again)
        }
      } catch (err) {
        console.error(err)
        setError('Could not load survey.')
      } finally {
        setLoading(false)
      }
    })()
  }, [eventId, router])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!rating) { setError('Please choose a star rating.'); return }
    if (attendAgain === null) { setError('Please answer whether you would attend again.'); return }

    setSubmitting(true)
    setError('')

    try {
      const res = await fetch(`/api/events/${eventId}/survey`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ overall_rating: rating, enjoyed, improve, attend_again: attendAgain })
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Failed to submit.'); return }
      setExisting(data.survey)
      setSubmitted(true)
    } catch {
      setError('Network error — try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  const eventEnded = event?.end_date && new Date(event.end_date) < new Date()

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link href={`/events/${eventId}`} className="text-sm text-primary hover:text-primary-600">
            ← Back to event
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-3">
            {event?.title ? `Feedback — ${event.title}` : 'Event Feedback'}
          </h1>
          {event?.end_date && (
            <p className="text-sm text-gray-500 mt-1">
              {eventEnded ? 'Event ended' : 'Event ends'}{' '}
              {new Date(event.end_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </p>
          )}
        </div>

        {/* Organizer aggregate view */}
        {isOrganizer && aggregate && (
          <AggregatePanel aggregate={aggregate} />
        )}

        {/* Survey form */}
        {!isOrganizer && (
          <>
            {!eligible && (
              <div className="card p-6 text-center">
                <p className="text-gray-600 mb-4">
                  Only confirmed attendees can submit feedback for this event.
                </p>
                <Link href={`/events/${eventId}`} className="btn-primary">
                  View event
                </Link>
              </div>
            )}

            {eligible && submitted && (
              <div className="card p-8 text-center">
                <div className="w-16 h-16 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
                  <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-gray-900 mb-2">Thank you!</h2>
                <p className="text-gray-600 mb-6">Your feedback has been submitted.</p>
                <div className="flex gap-3 justify-center">
                  <Link href="/registrations" className="btn-outline">My registrations</Link>
                  <Link href="/events" className="btn-primary">Browse events</Link>
                </div>
              </div>
            )}

            {eligible && !submitted && (
              <div className="card p-6">
                {existing && (
                  <div className="bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-lg px-4 py-3 mb-5">
                    You already submitted feedback for this event. You can update it below.
                  </div>
                )}

                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 mb-5">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Star rating */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-3">
                      Overall rating <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center gap-2">
                      {STARS.map(star => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          onMouseEnter={() => setHover(star)}
                          onMouseLeave={() => setHover(0)}
                          className="focus:outline-none transition-transform hover:scale-110"
                          aria-label={`${star} star${star !== 1 ? 's' : ''}`}
                        >
                          <svg
                            className="w-10 h-10 transition-colors"
                            fill={(hover || rating) >= star ? '#f59e0b' : 'none'}
                            stroke={(hover || rating) >= star ? '#f59e0b' : '#d1d5db'}
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                          </svg>
                        </button>
                      ))}
                      {(hover || rating) > 0 && (
                        <span className="text-sm font-medium text-amber-700 ml-2">
                          {STAR_LABELS[hover || rating]}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* What did you enjoy */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      What did you enjoy most?
                    </label>
                    <textarea
                      value={enjoyed}
                      onChange={e => setEnjoyed(e.target.value)}
                      rows={3}
                      placeholder="The speakers, networking, venue…"
                      className="input w-full"
                    />
                  </div>

                  {/* What could be improved */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      What could be improved?
                    </label>
                    <textarea
                      value={improve}
                      onChange={e => setImprove(e.target.value)}
                      rows={3}
                      placeholder="Timing, food, parking, audio…"
                      className="input w-full"
                    />
                  </div>

                  {/* Would attend again */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Would you attend this event again? <span className="text-red-500">*</span>
                    </label>
                    <div className="flex gap-3">
                      {[true, false].map(val => (
                        <button
                          key={String(val)}
                          type="button"
                          onClick={() => setAttendAgain(val)}
                          className={`flex-1 py-2.5 px-4 rounded-lg border-2 text-sm font-medium transition-colors ${
                            attendAgain === val
                              ? val
                                ? 'border-green-500 bg-green-50 text-green-800'
                                : 'border-red-400 bg-red-50 text-red-800'
                              : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          {val ? 'Yes, definitely' : 'No / not sure'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? 'Submitting…' : existing ? 'Update feedback' : 'Submit feedback'}
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function AggregatePanel({ aggregate }) {
  if (aggregate.total === 0) {
    return (
      <div className="card p-8 text-center mb-6">
        <p className="text-gray-500">No survey responses yet.</p>
      </div>
    )
  }

  const maxCount = Math.max(...aggregate.rating_distribution.map(r => r.count), 1)

  return (
    <div className="card p-6 mb-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Survey Results</h2>

      {/* Summary chips */}
      <div className="flex flex-wrap gap-4 mb-6">
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 text-center">
          <p className="text-3xl font-bold text-amber-700">{aggregate.avg_rating}</p>
          <p className="text-xs text-amber-600 mt-0.5">avg rating</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-3 text-center">
          <p className="text-3xl font-bold text-blue-700">{aggregate.total}</p>
          <p className="text-xs text-blue-600 mt-0.5">responses</p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl px-5 py-3 text-center">
          <p className="text-3xl font-bold text-green-700">{aggregate.attend_again_pct}%</p>
          <p className="text-xs text-green-600 mt-0.5">would attend again</p>
        </div>
      </div>

      {/* Rating distribution */}
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Rating breakdown</p>
        <div className="space-y-2">
          {[5, 4, 3, 2, 1].map(star => {
            const row = aggregate.rating_distribution.find(r => r.rating === star) || { count: 0 }
            const pct = Math.round((row.count / maxCount) * 100)
            return (
              <div key={star} className="flex items-center gap-3">
                <span className="text-xs text-gray-500 w-6 text-right">{star}★</span>
                <div className="flex-1 bg-gray-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-amber-400 h-full rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs text-gray-500 w-5">{row.count}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Comments */}
      {aggregate.comments.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Attendee comments</p>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {aggregate.comments.map((c, i) => (
              <div key={i} className={`text-sm p-3 rounded-lg border ${
                c.type === 'enjoyed'
                  ? 'bg-green-50 border-green-100 text-green-900'
                  : 'bg-orange-50 border-orange-100 text-orange-900'
              }`}>
                <span className="text-xs font-medium uppercase tracking-wide opacity-60 block mb-0.5">
                  {c.type === 'enjoyed' ? 'Enjoyed' : 'Improve'}
                </span>
                {c.text}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
