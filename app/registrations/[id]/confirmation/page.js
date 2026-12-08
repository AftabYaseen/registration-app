'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import { QRCodeCanvas } from 'qrcode.react'
import { googleCalendarUrl, outlookCalendarUrl } from '@/lib/calendar'

export default function RegistrationConfirmationPage() {
  const params = useParams()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [registration, setRegistration] = useState(null)
  const [event, setEvent] = useState(null)
  const [ticketType, setTicketType] = useState(null)
  const [error, setError] = useState(null)

  const pollRef = useRef(null)
  useEffect(() => () => clearTimeout(pollRef.current), [])

  useEffect(() => {
    loadRegistration()
  }, [params.id])

  const loadRegistration = async () => {
    try {
      const user = await getCurrentUser()
      if (!user) {
        router.push('/login')
        return
      }

      const supabase = createClient()

      const { data: reg, error: regError } = await supabase
        .from('registrations')
        .select('*')
        .eq('id', params.id)
        .single()

      if (regError) throw regError
      if (!reg) {
        setError('Registration not found.')
        return
      }

      // Only allow the owner of the registration to see it.
      if (reg.user_id !== user.id) {
        setError('You do not have access to this registration.')
        return
      }

      setRegistration(reg)
      clearTimeout(pollRef.current)
      if (reg.payment_status === 'pending_payment') {
        pollRef.current = setTimeout(() => { loadRegistration() }, 4000)
      }

      // Load the related event
      if (reg.event_id) {
        const { data: ev } = await supabase
          .from('events')
          .select('id, title, description, short_description, start_date, end_date, venue_name, venue_address, venue_city, venue_state, is_virtual, virtual_platform, virtual_link, contact_email')
          .eq('id', reg.event_id)
          .single()
        setEvent(ev)
      }

      // Load the related ticket type (if the registration row has a direct
      // ticket_type_id — older registrations may use a ticket_selections join
      // table instead, which we'll surface separately if needed).
      if (reg.ticket_type_id) {
        const { data: tt } = await supabase
          .from('ticket_types')
          .select('id, name, description, price, includes_items')
          .eq('id', reg.ticket_type_id)
          .single()
        setTicketType(tt)
      }
    } catch (err) {
      console.error('Error loading confirmation:', err)
      setError('Could not load this registration.')
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (dateString) => {
    if (!dateString) return ''
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatCurrency = (amount) => {
    if (amount == null) return '$0.00'
    // total_amount is stored in dollars (multiplied from ticket_type.price)
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(Number(amount) || 0)
  }

  const statusBadge = (status) => {
    const map = {
      confirmed: { bg: 'bg-green-100', text: 'text-green-800', label: 'Confirmed' },
      pending: { bg: 'bg-yellow-100', text: 'text-yellow-800', label: 'Pending Payment' },
      cancelled: { bg: 'bg-red-100', text: 'text-red-800', label: 'Cancelled' },
      checked_in: { bg: 'bg-blue-100', text: 'text-blue-800', label: 'Checked In' }
    }
    const s = map[status] || map.pending
    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${s.bg} ${s.text}`}>
        {s.label}
      </span>
    )
  }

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
          <div className="w-16 h-16 mx-auto mb-4 bg-red-100 rounded-full flex items-center justify-center">
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Something went wrong</h1>
          <p className="text-gray-600 mb-6">{error}</p>
          <Link href="/registrations" className="btn-primary">View My Registrations</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8 print:bg-white print:py-0">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 print-ticket">
        {/* Success Banner */}
        <div className="card p-8 mb-6 text-center">
          <div className="w-20 h-20 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
            <svg className="w-12 h-12 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {registration.status === 'pending' ? 'Registration Submitted' : 'You’re Registered!'}
          </h1>
          <p className="text-gray-600 mb-4">
            {registration.status === 'pending'
              ? 'Your registration is reserved. Complete payment to confirm your spot.'
              : 'A confirmation has been saved to your account.'}
          </p>
          <div className="flex justify-center">{statusBadge(registration.status)}</div>
        </div>

        {/* Confirmation Code + QR */}
        <div className="card p-6 mb-6">
          <div className="text-center">
            <p className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-2">
              Confirmation Code
            </p>
            <p className="text-3xl font-mono font-bold text-gray-900 tracking-wider mb-4">
              {registration.confirmation_code || registration.id}
            </p>

            <div className="inline-block bg-white p-4 rounded-lg border border-gray-200">
              <QRCodeCanvas
                value={registration.confirmation_code || registration.id}
                size={192}
                level="M"
                includeMargin={false}
              />
            </div>

            <p className="text-sm text-gray-500 mt-3">
              Show this code or QR at the event for check-in.
            </p>

            {registration.checked_in_at && (
              <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-medium">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Checked in {new Date(registration.checked_in_at).toLocaleString()}
              </div>
            )}
          </div>
        </div>

        {/* Event Details */}
        {event && (
          <div className="card p-6 mb-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Event Details</h2>
            <div className="space-y-3">
              <div>
                <p className="text-sm text-gray-500">Event</p>
                <p className="font-medium text-gray-900">{event.title}</p>
                {event.short_description && (
                  <p className="text-sm text-gray-600">{event.short_description}</p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-500">Starts</p>
                  <p className="text-gray-900">{formatDate(event.start_date)}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Ends</p>
                  <p className="text-gray-900">{formatDate(event.end_date)}</p>
                </div>
              </div>

              <div>
                <p className="text-sm text-gray-500">Location</p>
                {event.is_virtual ? (
                  <div>
                    <p className="text-gray-900">Online{event.virtual_platform ? ` — ${event.virtual_platform}` : ''}</p>
                    {event.virtual_link && registration.status !== 'pending' && (
                      <a
                        href={event.virtual_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:text-primary-600 break-all"
                      >
                        {event.virtual_link}
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="text-gray-900">
                    {event.venue_name && <p>{event.venue_name}</p>}
                    {event.venue_address && <p className="text-sm text-gray-600">{event.venue_address}</p>}
                    {(event.venue_city || event.venue_state) && (
                      <p className="text-sm text-gray-600">
                        {event.venue_city}{event.venue_city && event.venue_state && ', '}{event.venue_state}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Add to Calendar — only show for confirmed registrations with an event */}
        {event && registration.status !== 'pending' && (
          <div className="card p-6 mb-6 print:hidden">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Add to Calendar</h2>
            <div className="flex flex-wrap gap-3">
              <a
                href={googleCalendarUrl(event)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline flex items-center gap-2 text-sm"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19.5 3h-1.5V1.5A.5.5 0 0 0 17.5 1h-1a.5.5 0 0 0-.5.5V3H8V1.5A.5.5 0 0 0 7.5 1h-1a.5.5 0 0 0-.5.5V3H4.5A2.5 2.5 0 0 0 2 5.5v15A2.5 2.5 0 0 0 4.5 23h15a2.5 2.5 0 0 0 2.5-2.5v-15A2.5 2.5 0 0 0 19.5 3zM20 20.5a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5V9h16v11.5z"/>
                </svg>
                Google Calendar
              </a>
              <a
                href={outlookCalendarUrl(event)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline flex items-center gap-2 text-sm"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19.5 3h-1.5V1.5A.5.5 0 0 0 17.5 1h-1a.5.5 0 0 0-.5.5V3H8V1.5A.5.5 0 0 0 7.5 1h-1a.5.5 0 0 0-.5.5V3H4.5A2.5 2.5 0 0 0 2 5.5v15A2.5 2.5 0 0 0 4.5 23h15a2.5 2.5 0 0 0 2.5-2.5v-15A2.5 2.5 0 0 0 19.5 3zM20 20.5a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5V9h16v11.5z"/>
                </svg>
                Outlook
              </a>
              <a
                href={`/api/calendar/${registration.id}`}
                download
                className="btn-outline flex items-center gap-2 text-sm"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download .ics
              </a>
            </div>
          </div>
        )}

        {/* Ticket Details */}
        <div className="card p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Ticket</h2>
          <div className="flex justify-between items-start mb-3">
            <div>
              <p className="font-medium text-gray-900">
                {ticketType?.name || 'General Admission'}
              </p>
              {ticketType?.description && (
                <p className="text-sm text-gray-600">{ticketType.description}</p>
              )}
              <p className="text-sm text-gray-500 mt-1">
                Quantity: {registration.quantity || 1}
              </p>
            </div>
            <p className="text-lg font-semibold text-gray-900">
              {formatCurrency(registration.total_amount)}
            </p>
          </div>

          {ticketType?.includes_items && ticketType.includes_items.length > 0 && (
            <div className="pt-3 border-t border-gray-200">
              <p className="text-xs text-gray-500 mb-1">Includes:</p>
              <ul className="text-sm text-gray-700">
                {ticketType.includes_items.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Pending payment notice — placeholder until Stripe is wired up */}
        {registration.status === 'pending' && registration.payment_status === 'pending_payment' && (
          <div className="card p-6 mb-6 border-l-4 border-amber-400 bg-amber-50">
            <h3 className="font-semibold text-gray-900 mb-1">Confirming payment</h3>
            <p className="text-sm text-gray-700">
              Your spot is reserved. This page updates when Authorize.net confirms the charge, and a confirmation email is sent then.
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center print:hidden">
          <button
            onClick={() => window.print()}
            className="btn-outline text-center flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            Print Ticket
          </button>
          {registration.status !== 'pending' && (
            <>
              <Link
                href={`/registrations/${registration.id}/badge`}
                className="btn-outline text-center flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                </svg>
                Print Badge
              </Link>
              <Link
                href={`/registrations/${registration.id}/invoice`}
                className="btn-outline text-center flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Download Invoice
              </Link>
            </>
          )}
          <Link href="/registrations" className="btn-outline text-center">
            View All My Registrations
          </Link>
          {event && (
            <Link href={`/events/${event.id}`} className="btn-outline text-center">
              View Event
            </Link>
          )}
          {event && registration.status !== 'pending' && (
            <>
              <Link href={`/events/${event.id}/survey`} className="btn-outline text-center flex items-center justify-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                </svg>
                Leave Feedback
              </Link>
              <Link href={`/events/${event.id}/network`} className="btn-outline text-center flex items-center justify-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                Meet Attendees
              </Link>
            </>
          )}
          <Link href="/events" className="btn-primary text-center print:hidden">
            Browse More Events
          </Link>
        </div>

        <style>{`
          @media print {
            body * { visibility: hidden; }
            .print-ticket, .print-ticket * { visibility: visible; }
            .print-ticket { position: fixed; top: 0; left: 0; width: 100%; padding: 24px; }
          }
        `}</style>

        {event?.contact_email && (
          <p className="text-center text-sm text-gray-500 mt-6">
            Questions? Contact{' '}
            <a href={`mailto:${event.contact_email}`} className="text-primary hover:text-primary-600">
              {event.contact_email}
            </a>
          </p>
        )}
      </div>
    </div>
  )
}
