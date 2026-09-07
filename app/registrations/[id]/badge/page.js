'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import { QRCodeCanvas } from 'qrcode.react'

export default function BadgePage() {
  const params = useParams()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [data, setData] = useState(null) // { registration, event, profile, ticketType }

  useEffect(() => {
    ;(async () => {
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
        if (reg.user_id !== user.id) { setError('Access denied.'); return }

        const [{ data: ev }, { data: profile }, { data: tt }] = await Promise.all([
          reg.event_id
            ? supabase.from('events').select('id, title, start_date, end_date, venue_name, venue_city, venue_state, is_virtual').eq('id', reg.event_id).single()
            : Promise.resolve({ data: null }),
          supabase.from('user_profiles').select('first_name, last_name, company, job_title').eq('id', user.id).single(),
          reg.ticket_type_id
            ? supabase.from('ticket_types').select('name').eq('id', reg.ticket_type_id).single()
            : Promise.resolve({ data: null })
        ])

        setData({ registration: reg, event: ev, profile: profile || {}, ticketType: tt })
      } catch (err) {
        console.error(err)
        setError('Could not load badge.')
      } finally {
        setLoading(false)
      }
    })()
  }, [params.id, router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white rounded-xl p-8 text-center max-w-sm shadow">
          <p className="text-gray-700 mb-4">{error}</p>
          <Link href="/registrations" className="btn-primary">Back to registrations</Link>
        </div>
      </div>
    )
  }

  const { registration, event, profile, ticketType } = data
  const name = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'Attendee'
  const code = registration.confirmation_code || registration.id
  const location = event?.is_virtual
    ? 'Virtual'
    : [event?.venue_name, event?.venue_city, event?.venue_state].filter(Boolean).join(', ') || ''
  const dateStr = event?.start_date
    ? new Date(event.start_date).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })
    : ''

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .badge-root, .badge-root * { visibility: visible; }
          .badge-root { position: fixed; top: 0; left: 0; width: 100%; display: flex; align-items: center; justify-content: center; background: white; }
          .no-print { display: none !important; }
        }
        @page { size: A6 landscape; margin: 0; }
      `}</style>

      {/* Toolbar */}
      <div className="no-print bg-gray-800 text-white px-6 py-3 flex items-center gap-4">
        <Link href={`/registrations/${params.id}/confirmation`} className="text-sm text-gray-300 hover:text-white">
          ← Back to ticket
        </Link>
        <span className="text-gray-500">|</span>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 text-sm font-medium bg-white text-gray-900 px-4 py-1.5 rounded-lg hover:bg-gray-100"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          Print badge
        </button>
        <p className="text-xs text-gray-400 ml-auto hidden sm:block">
          Best printed on A6 card stock (landscape)
        </p>
      </div>

      {/* Preview background */}
      <div className="no-print min-h-screen bg-gray-200 flex items-center justify-center py-12 px-4">
        <div className="text-center mb-4 absolute top-20 left-1/2 -translate-x-1/2 text-xs text-gray-500 no-print">
          Preview
        </div>
        <BadgeCard name={name} profile={profile} event={event} code={code} location={location} dateStr={dateStr} ticketType={ticketType} />
      </div>

      {/* Print-only badge */}
      <div className="badge-root hidden print:flex items-center justify-center w-full h-full">
        <BadgeCard name={name} profile={profile} event={event} code={code} location={location} dateStr={dateStr} ticketType={ticketType} />
      </div>
    </>
  )
}

function BadgeCard({ name, profile, event, code, location, dateStr, ticketType }) {
  return (
    <div
      style={{
        width: '148mm',
        minHeight: '105mm',
        background: 'white',
        borderRadius: '8px',
        boxShadow: '0 4px 24px rgba(0,0,0,0.15)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        border: '1px solid #e5e7eb'
      }}
    >
      {/* Top color strip */}
      <div style={{ background: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)', padding: '14px 20px 12px' }}>
        <p style={{ margin: 0, fontSize: '10px', fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'rgba(255,255,255,0.75)' }}>
          {event?.title || 'Event Badge'}
        </p>
        {ticketType?.name && (
          <p style={{ margin: '2px 0 0', fontSize: '10px', color: 'rgba(255,255,255,0.6)' }}>
            {ticketType.name}
          </p>
        )}
      </div>

      {/* Main content */}
      <div style={{ display: 'flex', flex: 1, padding: '16px 20px' }}>
        {/* Left: name + details */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingRight: '16px' }}>
          <p style={{ margin: 0, fontSize: '26px', fontWeight: 800, color: '#111827', lineHeight: 1.1 }}>
            {name}
          </p>
          {(profile.job_title || profile.company) && (
            <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#4b5563', lineHeight: 1.4 }}>
              {[profile.job_title, profile.company].filter(Boolean).join(' · ')}
            </p>
          )}

          <div style={{ marginTop: 'auto', paddingTop: '12px' }}>
            {dateStr && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                <svg width="11" height="11" fill="none" stroke="#6b7280" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span style={{ fontSize: '10px', color: '#6b7280' }}>{dateStr}</span>
              </div>
            )}
            {location && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <svg width="11" height="11" fill="none" stroke="#6b7280" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span style={{ fontSize: '10px', color: '#6b7280' }}>{location}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: QR code */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderLeft: '1px solid #f3f4f6', paddingLeft: '16px', minWidth: '90px' }}>
          <div style={{ background: 'white', padding: '4px', borderRadius: '6px', border: '1px solid #e5e7eb' }}>
            <QRCodeCanvas value={code} size={80} level="M" includeMargin={false} />
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '8px', letterSpacing: '1px', color: '#9ca3af', textAlign: 'center', fontFamily: 'monospace' }}>
            {code.slice(0, 8).toUpperCase()}
          </p>
        </div>
      </div>
    </div>
  )
}
