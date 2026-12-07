'use client'

import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import { redirectToAcceptHosted } from '@/lib/authorizenet/redirect'

const EMPTY_ATTENDEE = { name: '', email: '', dietary_restrictions: [] }

export default function GroupRegisterPage({ params }) {
  const { id: eventId } = use(params)
  const router = useRouter()

  const [event, setEvent] = useState(null)
  const [ticketTypes, setTicketTypes] = useState([])
  const [selectedTicketId, setSelectedTicketId] = useState('')
  const [attendees, setAttendees] = useState([{ ...EMPTY_ATTENDEE }, { ...EMPTY_ATTENDEE }])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(null)
  const [authed, setAuthed] = useState(false)

  useEffect(() => {
    async function load() {
      const user = await getCurrentUser()
      if (!user) { router.push(`/login?redirectTo=/events/${eventId}/group-register`); return }
      setAuthed(true)

      const supabase = createClient()
      const [{ data: ev }, { data: tickets }] = await Promise.all([
        supabase.from('events').select('id, title, start_date, end_date, venue_name, venue_city, status, registration_start_date, registration_end_date').eq('id', eventId).single(),
        supabase.from('ticket_types').select('id, name, price, quantity_available, quantity_sold, is_active, description').eq('event_id', eventId).eq('is_active', true).order('price'),
      ])
      setEvent(ev)
      setTicketTypes(tickets || [])
      if (tickets?.length > 0) setSelectedTicketId(tickets[0].id)
      setLoading(false)
    }
    Promise.resolve().then(() => load())
  }, [eventId, router])

  function addAttendee() {
    if (attendees.length >= 50) return
    setAttendees(prev => [...prev, { ...EMPTY_ATTENDEE }])
  }

  function removeAttendee(idx) {
    if (attendees.length <= 1) return
    setAttendees(prev => prev.filter((_, i) => i !== idx))
  }

  function updateAttendee(idx, field, value) {
    setAttendees(prev => prev.map((a, i) => i === idx ? { ...a, [field]: value } : a))
  }

  function fillFromCSV(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      const lines = ev.target.result.split('\n').map(l => l.trim()).filter(Boolean)
      const parsed = []
      for (const line of lines) {
        const [name, email] = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''))
        if (name && email && email.includes('@')) parsed.push({ name, email, dietary_restrictions: [] })
      }
      if (parsed.length > 0) setAttendees(parsed.slice(0, 50))
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    const validAttendees = attendees.filter(a => a.name.trim() && a.email.trim())
    if (validAttendees.length === 0) { setError('Please add at least one attendee with name and email.'); return }

    for (const a of validAttendees) {
      if (!a.email.includes('@')) { setError(`Invalid email: ${a.email}`); return }
    }

    if (!selectedTicketId) { setError('Please select a ticket type.'); return }

    setSubmitting(true)
    const res = await fetch('/api/registrations/group', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ event_id: eventId, ticket_type_id: selectedTicketId, attendees: validAttendees }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setError(data.error || 'Registration failed'); setSubmitting(false); return }

    if (data.requires_payment) {
      const ids = (data.registrations || []).map(row => row.id)
      const checkoutRes = await fetch('/api/authorizenet/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ registration_ids: ids }),
      })
      const checkout = await checkoutRes.json().catch(() => ({}))
      if (!checkoutRes.ok) {
        setError(checkout.error || 'Registration was saved, but payment could not be started.')
        setSubmitting(false)
        return
      }
      redirectToAcceptHosted(checkout)
      return
    }

    setSuccess({ count: data.count, requiresPayment: false })
    setSubmitting(false)
  }

  const selectedTicket = ticketTypes.find(t => t.id === selectedTicketId)
  const validCount = attendees.filter(a => a.name.trim() && a.email.trim()).length
  const totalPrice = selectedTicket ? (Number(selectedTicket.price) || 0) * validCount : 0
  const remaining = selectedTicket?.quantity_available != null
    ? selectedTicket.quantity_available - (selectedTicket.quantity_sold || 0)
    : null

  if (loading || !authed) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 mb-4">Event not found.</p>
          <Link href="/browse" className="text-primary hover:underline">Browse events</Link>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 shadow-sm p-8 text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5">
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Group Registered!</h2>
          <p className="text-gray-600 text-sm mb-1">
            <strong>{success.count}</strong> attendee{success.count !== 1 ? 's' : ''} registered for <strong>{event.title}</strong>.
          </p>
          {success.requiresPayment && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 my-4">
              Payment is required to confirm these registrations. Please contact the organizer.
            </p>
          )}
          <div className="flex gap-3 mt-6">
            <Link href={`/events/${eventId}`} className="flex-1 py-2.5 text-sm font-semibold text-center border border-gray-200 rounded-xl text-gray-700 hover:bg-gray-50">
              Back to Event
            </Link>
            <Link href="/dashboard" className="flex-1 py-2.5 text-sm font-semibold text-center bg-primary text-white rounded-xl hover:bg-primary-600">
              My Dashboard
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Back link */}
        <Link href={`/events/${eventId}`} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 mb-6">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          Back to {event.title}
        </Link>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {/* Header */}
          <div className="bg-primary/5 border-b border-gray-100 px-6 py-5">
            <h1 className="text-xl font-bold text-gray-900">Group Registration</h1>
            <p className="text-sm text-gray-500 mt-0.5">{event.title} — Register multiple attendees at once</p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-7">
            {/* Ticket type selector */}
            {ticketTypes.length > 0 && (
              <section>
                <h2 className="text-sm font-semibold text-gray-700 mb-3">Ticket Type</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ticketTypes.map(t => {
                    const rem = t.quantity_available != null ? t.quantity_available - (t.quantity_sold || 0) : null
                    const isSoldOut = rem !== null && rem <= 0
                    return (
                      <label
                        key={t.id}
                        className={`relative flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                          isSoldOut ? 'opacity-50 cursor-not-allowed bg-gray-50' :
                          selectedTicketId === t.id ? 'border-primary bg-primary/5 ring-1 ring-primary' :
                          'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="ticket_type"
                          value={t.id}
                          checked={selectedTicketId === t.id}
                          onChange={() => !isSoldOut && setSelectedTicketId(t.id)}
                          disabled={isSoldOut}
                          className="mt-0.5 accent-primary"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm text-gray-900">{t.name}</p>
                          {t.description && <p className="text-xs text-gray-500 mt-0.5">{t.description}</p>}
                          <p className="text-sm font-bold text-primary mt-1">
                            {Number(t.price) === 0 ? 'Free' : `$${Number(t.price).toFixed(2)} / person`}
                          </p>
                          {rem !== null && (
                            <p className={`text-xs mt-0.5 ${rem <= 5 ? 'text-red-500' : 'text-gray-400'}`}>
                              {isSoldOut ? 'Sold out' : `${rem} left`}
                            </p>
                          )}
                        </div>
                      </label>
                    )
                  })}
                </div>
              </section>
            )}

            {/* CSV import */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-gray-700">Attendees ({attendees.length})</h2>
                <label className="text-xs text-primary font-medium cursor-pointer hover:underline">
                  Import CSV (name, email)
                  <input type="file" accept=".csv,.txt" className="sr-only" onChange={fillFromCSV} />
                </label>
              </div>

              <div className="space-y-3">
                {attendees.map((a, idx) => (
                  <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                    <input
                      type="text"
                      placeholder={`Attendee ${idx + 1} name`}
                      value={a.name}
                      onChange={e => updateAttendee(idx, 'name', e.target.value)}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    />
                    <input
                      type="email"
                      placeholder="email@example.com"
                      value={a.email}
                      onChange={e => updateAttendee(idx, 'email', e.target.value)}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => removeAttendee(idx)}
                      disabled={attendees.length <= 1}
                      className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-red-500 disabled:opacity-20 transition-colors"
                      aria-label="Remove attendee"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-3 mt-4">
                <button
                  type="button"
                  onClick={addAttendee}
                  disabled={attendees.length >= 50}
                  className="flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary-600 disabled:opacity-50"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                  Add attendee
                </button>
                {attendees.length >= 50 && (
                  <span className="text-xs text-gray-400 self-center">Maximum 50 attendees</span>
                )}
              </div>
            </section>

            {/* Order summary */}
            {validCount > 0 && selectedTicket && (
              <section className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Order Summary</h3>
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>{selectedTicket.name} × {validCount}</span>
                  <span>{totalPrice === 0 ? 'Free' : `$${totalPrice.toFixed(2)}`}</span>
                </div>
                {remaining !== null && validCount > remaining && (
                  <p className="text-xs text-red-600 mt-1">⚠ Only {remaining} ticket(s) available — reduce attendee count.</p>
                )}
                <div className="border-t border-gray-200 mt-2 pt-2 flex justify-between text-sm font-bold text-gray-900">
                  <span>Total</span>
                  <span>{totalPrice === 0 ? 'Free' : `$${totalPrice.toFixed(2)}`}</span>
                </div>
              </section>
            )}

            {error && (
              <div role="alert" aria-live="assertive" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || validCount === 0 || !selectedTicketId}
              className="w-full py-3 bg-primary text-white text-sm font-bold rounded-xl hover:bg-primary-600 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Registering…' : `Register ${validCount} Attendee${validCount !== 1 ? 's' : ''}`}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
