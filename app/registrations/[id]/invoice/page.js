'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function InvoicePage() {
  const params = useParams()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const hasPrinted = useRef(false)

  useEffect(() => {
    loadInvoice()
  }, [params.id])

  // Auto-print once data loads (only once per page visit)
  useEffect(() => {
    if (data && !hasPrinted.current) {
      hasPrinted.current = true
      // Small delay so the DOM fully paints before print dialog opens
      const t = setTimeout(() => window.print(), 600)
      return () => clearTimeout(t)
    }
  }, [data])

  const loadInvoice = async () => {
    try {
      const user = await getCurrentUser()
      if (!user) { router.push('/login'); return }

      const supabase = createClient()

      const { data: reg, error: regErr } = await supabase
        .from('registrations')
        .select('*')
        .eq('id', params.id)
        .single()

      if (regErr || !reg) { setError('Registration not found.'); return }
      if (reg.user_id !== user.id) { setError('You do not have access to this invoice.'); return }

      const [{ data: event }, { data: ticketType }, { data: profile }] = await Promise.all([
        supabase
          .from('events')
          .select('id, title, start_date, end_date, venue_name, venue_address, venue_city, venue_state, venue_country, is_virtual, virtual_platform, contact_email, created_by')
          .eq('id', reg.event_id)
          .single(),
        reg.ticket_type_id
          ? supabase.from('ticket_types').select('id, name, price').eq('id', reg.ticket_type_id).single()
          : Promise.resolve({ data: null }),
        supabase
          .from('user_profiles')
          .select('first_name, last_name, email, company')
          .eq('id', user.id)
          .single(),
      ])

      setData({ reg, event, ticketType, profile, user })
    } catch (err) {
      console.error('Invoice load error:', err)
      setError('Could not load invoice.')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md p-8">
          <p className="text-red-600 font-medium mb-4">{error}</p>
          <button onClick={() => router.back()} className="btn-outline">Go back</button>
        </div>
      </div>
    )
  }

  const { reg, event, ticketType, profile } = data

  const qty       = Number(reg.quantity) || 1
  const unitPrice = Number(ticketType?.price) || 0
  const subtotal  = unitPrice * qty
  const discount  = Number(reg.discount_amount) || 0
  const total     = Number(reg.total_amount) || 0
  const isFree    = total === 0

  const invoiceNum = `INV-${reg.confirmation_code || reg.id.slice(0, 8).toUpperCase()}`
  const issuedDate = new Date(reg.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const eventDate  = event?.start_date
    ? new Date(event.start_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : '—'

  const venue = event?.is_virtual
    ? `Online${event.virtual_platform ? ` — ${event.virtual_platform}` : ''}`
    : [event?.venue_name, event?.venue_city, event?.venue_state, event?.venue_country].filter(Boolean).join(', ') || '—'

  const paymentLabel = {
    paid: 'Paid',
    free: 'Free',
    pending_payment: 'Awaiting Payment',
    refunded: 'Refunded',
  }[reg.payment_status] || reg.payment_status || '—'

  const paymentColor = {
    paid: '#16a34a',
    free: '#16a34a',
    pending_payment: '#d97706',
    refunded: '#6b7280',
  }[reg.payment_status] || '#6b7280'

  const fmt = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)

  return (
    <>
      {/* ── Action bar — hidden on print ── */}
      <div className="print:hidden bg-gray-900 text-white px-6 py-3 flex items-center gap-4">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
        <span className="text-gray-600 text-sm ml-auto">{invoiceNum}</span>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 bg-white text-gray-900 text-sm font-semibold px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Download PDF
        </button>
      </div>

      {/* ── Invoice document ── */}
      <div className="min-h-screen bg-gray-100 print:bg-white py-8 print:py-0">
        <div
          id="invoice-doc"
          className="max-w-2xl mx-auto bg-white print:max-w-none print:shadow-none shadow-lg"
          style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}
        >
          {/* Header */}
          <div style={{ padding: '48px 48px 32px', borderBottom: '2px solid #111827' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#111827', letterSpacing: '-0.3px' }}>
                  At The Roc
                </div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>Event Registration Platform</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: '#111827', letterSpacing: '-0.5px' }}>
                  INVOICE
                </div>
                <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#6b7280', marginTop: 2 }}>
                  {invoiceNum}
                </div>
              </div>
            </div>
          </div>

          {/* Bill To + Invoice Meta */}
          <div style={{ padding: '32px 48px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, borderBottom: '1px solid #e5e7eb' }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#9ca3af', marginBottom: 8 }}>
                Bill To
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#111827' }}>
                {profile?.first_name} {profile?.last_name}
              </div>
              {profile?.company && (
                <div style={{ fontSize: 13, color: '#6b7280', marginTop: 2 }}>{profile.company}</div>
              )}
              <div style={{ fontSize: 13, color: '#6b7280', marginTop: 2 }}>
                {profile?.email || data.user?.email}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#9ca3af', marginBottom: 8 }}>
                Invoice Details
              </div>
              <table style={{ fontSize: 13, borderCollapse: 'collapse', width: '100%' }}>
                <tbody>
                  <tr>
                    <td style={{ color: '#6b7280', paddingBottom: 4, paddingRight: 16 }}>Invoice&nbsp;#</td>
                    <td style={{ color: '#111827', fontWeight: 500, fontFamily: 'monospace' }}>{invoiceNum}</td>
                  </tr>
                  <tr>
                    <td style={{ color: '#6b7280', paddingBottom: 4, paddingRight: 16 }}>Issued</td>
                    <td style={{ color: '#111827' }}>{issuedDate}</td>
                  </tr>
                  <tr>
                    <td style={{ color: '#6b7280', paddingBottom: 4, paddingRight: 16 }}>Status</td>
                    <td>
                      <span style={{ color: paymentColor, fontWeight: 600 }}>{paymentLabel}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Event Info */}
          <div style={{ padding: '24px 48px', background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#9ca3af', marginBottom: 8 }}>
              Event
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#111827' }}>{event?.title}</div>
            <div style={{ display: 'flex', gap: 24, marginTop: 6, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 13, color: '#6b7280' }}>
                <span style={{ fontWeight: 500, color: '#374151' }}>Date: </span>{eventDate}
              </div>
              <div style={{ fontSize: 13, color: '#6b7280' }}>
                <span style={{ fontWeight: 500, color: '#374151' }}>Venue: </span>{venue}
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div style={{ padding: '32px 48px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #111827' }}>
                  <th style={{ textAlign: 'left', paddingBottom: 10, fontWeight: 700, color: '#111827' }}>Description</th>
                  <th style={{ textAlign: 'center', paddingBottom: 10, fontWeight: 700, color: '#111827', width: 60 }}>Qty</th>
                  <th style={{ textAlign: 'right', paddingBottom: 10, fontWeight: 700, color: '#111827', width: 100 }}>Unit Price</th>
                  <th style={{ textAlign: 'right', paddingBottom: 10, fontWeight: 700, color: '#111827', width: 100 }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '14px 0', color: '#111827', fontWeight: 500 }}>
                    {ticketType?.name || 'General Admission'}
                    <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 400, marginTop: 2 }}>
                      {event?.title}
                    </div>
                  </td>
                  <td style={{ textAlign: 'center', padding: '14px 0', color: '#374151' }}>{qty}</td>
                  <td style={{ textAlign: 'right', padding: '14px 0', color: '#374151', fontVariantNumeric: 'tabular-nums' }}>
                    {fmt(unitPrice)}
                  </td>
                  <td style={{ textAlign: 'right', padding: '14px 0', color: '#111827', fontVariantNumeric: 'tabular-nums' }}>
                    {fmt(subtotal)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Totals */}
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <table style={{ fontSize: 14, borderCollapse: 'collapse', minWidth: 240 }}>
                <tbody>
                  {discount > 0 && (
                    <>
                      <tr>
                        <td style={{ padding: '5px 0', color: '#6b7280', paddingRight: 32 }}>Subtotal</td>
                        <td style={{ textAlign: 'right', color: '#374151', fontVariantNumeric: 'tabular-nums' }}>{fmt(subtotal)}</td>
                      </tr>
                      <tr>
                        <td style={{ padding: '5px 0', color: '#16a34a', paddingRight: 32 }}>
                          Discount
                          {reg.discount_code && (
                            <span style={{ fontSize: 11, marginLeft: 6, fontFamily: 'monospace', background: '#f0fdf4', padding: '1px 5px', borderRadius: 3 }}>
                              {reg.discount_code}
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', color: '#16a34a', fontVariantNumeric: 'tabular-nums' }}>-{fmt(discount)}</td>
                      </tr>
                    </>
                  )}
                  <tr style={{ borderTop: '2px solid #111827' }}>
                    <td style={{ padding: '10px 0 0', paddingRight: 32, fontWeight: 700, color: '#111827', fontSize: 16 }}>Total</td>
                    <td style={{ textAlign: 'right', padding: '10px 0 0', fontWeight: 800, color: '#111827', fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>
                      {isFree ? 'Free' : fmt(total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Footer */}
          <div style={{ padding: '20px 48px 40px', borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 12, color: '#9ca3af' }}>
              Confirmation code: <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#374151' }}>{reg.confirmation_code}</span>
            </div>
            {event?.contact_email && (
              <div style={{ fontSize: 12, color: '#9ca3af' }}>
                Questions? {event.contact_email}
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          @page { margin: 0.6in; size: A4; }
          body { background: white !important; }
          #invoice-doc {
            max-width: 100% !important;
            box-shadow: none !important;
          }
        }
      `}</style>
    </>
  )
}
