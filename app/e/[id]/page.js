'use client'

/**
 * /e/[id]  —  Public event landing page
 *
 * Fully public (no auth required). Designed to be shared externally —
 * the link an organizer sends to potential attendees, equivalent to an
 * Eventbrite event page. Redirects to /login (preserving this URL) only
 * when the visitor actually clicks "Register / Get Tickets".
 */

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { getCurrentUser } from '@/lib/auth'

// ─── helpers ─────────────────────────────────────────────────────────────────

function fmt(d, opts = {}) {
  return new Date(d).toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', ...opts
  })
}
function fmtShort(d) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
function fmtTime(d) {
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
}
function fmtPrice(p) { return p === 0 ? 'Free' : `$${Number(p).toFixed(2)}` }

function priceRange(tix) {
  if (!tix?.length) return null
  const prices = tix.map(t => t.price)
  const min = Math.min(...prices), max = Math.max(...prices)
  if (min === 0 && max === 0) return 'Free'
  if (min === 0) return `Free – $${max.toFixed(2)}`
  if (min === max) return `$${min.toFixed(2)}`
  return `$${min.toFixed(2)} – $${max.toFixed(2)}`
}

// ─── page ─────────────────────────────────────────────────────────────────────

export default function PublicEventPage() {
  const { id } = useParams()
  const router = useRouter()
  const supabase = createClient()

  // ── data ─────────────────────────────────────────────────────────────────
  const [event, setEvent] = useState(null)
  const [ticketTypes, setTicketTypes] = useState([])
  const [organizer, setOrganizer] = useState(null)
  const [org, setOrg] = useState(null)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState(null)

  useEffect(() => {
    async function load() {
      try {
        // Current user (optional — page is public)
        const me = await getCurrentUser().catch(() => null)
        setUser(me)

        // Event
        const { data: ev } = await supabase.from('events').select('*').eq('id', id).single()
        if (!ev) { setLoading(false); return }
        setEvent(ev)

        // Tickets
        const { data: tix } = await supabase
          .from('ticket_types').select('*').eq('event_id', id)
          .eq('is_active', true).order('price', { ascending: true })
        setTicketTypes(tix || [])

        // Organizer profile
        if (ev.created_by) {
          const { data: prof } = await supabase
            .from('user_profiles')
            .select('first_name, last_name, organization_id')
            .eq('id', ev.created_by).maybeSingle()
          if (prof) {
            setOrganizer(prof)
            if (prof.organization_id) {
              const { data: o } = await supabase
                .from('organizations').select('name, logo_url')
                .eq('id', prof.organization_id).maybeSingle()
              if (o) setOrg(o)
            }
          }
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id])

  // ── ticket state ──────────────────────────────────────────────────────────
  const [selected, setSelected] = useState({})
  const [discountInput, setDiscountInput] = useState('')
  const [discount, setDiscount] = useState(null)
  const [discountErr, setDiscountErr] = useState('')
  const [applyingDiscount, setApplyingDiscount] = useState(false)
  const [registering, setRegistering] = useState(false)
  const [attendeeInfo, setAttendeeInfo] = useState({
    dietary_restrictions: [], accessibility_needs: [],
    special_requirements: '', emergency_contact_name: '', emergency_contact_phone: ''
  })

  const DIETARY = ['Vegetarian', 'Vegan', 'Gluten-free', 'Halal', 'Kosher', 'Dairy-free', 'Nut allergy']
  const ACCESS  = ['Wheelchair access', 'Sign language interpretation', 'Large print materials', 'Hearing assistance']

  const toggleChip = (field, val) =>
    setAttendeeInfo(p => ({
      ...p,
      [field]: p[field].includes(val) ? p[field].filter(v => v !== val) : [...p[field], val]
    }))

  const setQty = (tid, qty) => {
    setSelected(p => ({ ...p, [tid]: Math.max(0, qty) }))
    setDiscount(null); setDiscountErr('')
  }

  const totalQty   = Object.values(selected).reduce((s, q) => s + q, 0)
  const subtotal   = Object.entries(selected).reduce((s, [tid, q]) => {
    const t = ticketTypes.find(x => x.id === tid)
    return s + (t?.price || 0) * q
  }, 0)
  const preTaxTotal = discount ? Number(discount.final_total) : subtotal
  const taxEnabled  = event?.tax_enabled && (parseFloat(event?.tax_rate) || 0) > 0
  const taxAmount   = taxEnabled ? preTaxTotal * (parseFloat(event.tax_rate) / 100) : 0
  const total       = preTaxTotal + taxAmount
  const items      = Object.entries(selected).filter(([, q]) => q > 0).map(([ticket_type_id, quantity]) => ({ ticket_type_id, quantity }))

  // ── discount ──────────────────────────────────────────────────────────────
  const applyDiscount = async () => {
    setDiscountErr(''); setDiscount(null)
    const code = discountInput.trim()
    if (!code) return
    if (!items.length) { setDiscountErr('Select at least one ticket first'); return }
    setApplyingDiscount(true)
    try {
      const res = await fetch('/api/discount-codes/validate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ event_id: id, code, items })
      })
      const body = await res.json()
      if (!res.ok || !body.valid) { setDiscountErr(body.error || 'Code not valid'); return }
      setDiscount(body)
    } catch { setDiscountErr('Could not check code — try again') }
    finally { setApplyingDiscount(false) }
  }

  // ── register ──────────────────────────────────────────────────────────────
  const handleRegister = async () => {
    if (!user) {
      router.push('/login?redirectTo=' + encodeURIComponent(window.location.pathname))
      return
    }
    if (!totalQty) return
    setRegistering(true)
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ event_id: id, items, attendee_info: attendeeInfo, discount_code: discount?.code })
      })
      const body = await res.json()
      if (!res.ok) { alert(body.error || 'Registration failed'); return }

      // If payment is needed, redirect to the appropriate checkout
      if (body.requires_payment) {
        const regIds = body.registrations.map(r => r.id)
        const checkoutEndpoint = body.payment_processor === 'authorizenet'
          ? '/api/authorizenet/checkout'
          : '/api/stripe/connect/checkout'
        const checkoutRes = await fetch(checkoutEndpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({ registration_ids: regIds })
        })
        const checkoutData = await checkoutRes.json()
        if (!checkoutRes.ok) { alert(checkoutData.error || 'Payment setup failed'); return }
        window.location.href = checkoutData.url
        return
      }

      const firstId = body.registrations?.[0]?.id
      router.push(firstId ? `/registrations/${firstId}/confirmation` : '/registrations')
    } catch { alert('Registration failed. Please try again.') }
    finally { setRegistering(false) }
  }

  const registerLabel = (() => {
    if (registering) return 'Processing…'
    if (!totalQty)   return 'Select Tickets'
    if (total === 0) return 'Register for Free'
    return `Get Tickets — $${total.toFixed(2)}`
  })()

  // ── derived ───────────────────────────────────────────────────────────────
  const isEventPast = event && new Date(event.start_date) < new Date()
  const isRegOpen   = (() => {
    if (!event) return false
    const now = new Date()
    if (event.registration_start_date && now < new Date(event.registration_start_date)) return false
    if (event.registration_end_date   && now > new Date(event.registration_end_date))   return false
    return event.status === 'registration_open' || event.status === 'published'
  })()

  const orgName = org?.name || (organizer ? `${organizer.first_name || ''} ${organizer.last_name || ''}`.trim() : null)

  // ── share ─────────────────────────────────────────────────────────────────
  const [copied, setCopied] = useState(false)
  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 2000)
    })
  }

  // ── loading / not found ───────────────────────────────────────────────────
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
    </div>
  )

  if (!event) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-white">
      <div className="text-6xl">🔍</div>
      <h1 className="text-2xl font-bold text-gray-800">Event Not Found</h1>
      <p className="text-gray-500">This event may have been removed or the link is incorrect.</p>
      <Link href="/browse" className="btn-primary mt-2">Browse Events</Link>
    </div>
  )

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-white">

      {/* ── Top nav ── */}
      <nav className="sticky top-0 z-30 bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="font-bold text-lg text-primary tracking-tight">
            At The Roc
          </Link>
          <div className="flex items-center gap-3">
            <button onClick={copyLink}
              className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-primary transition-colors">
              {copied
                ? <><svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/></svg><span className="text-green-600">Copied!</span></>
                : <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg> Share</>
              }
            </button>
            {user ? (
              <Link href="/dashboard" className="text-sm font-medium text-primary hover:underline">My Dashboard</Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/login" className="text-sm font-medium text-gray-700 hover:text-primary">Sign in</Link>
                <Link href="/register" className="btn-primary text-sm px-4 py-1.5">Get started</Link>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* ── Hero image ── */}
      <div className="w-full h-64 sm:h-80 md:h-96 bg-gradient-to-br from-primary to-secondary overflow-hidden relative">
        {(event.banner_image_url || event.featured_image_url) ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={event.banner_image_url || event.featured_image_url}
              alt={event.title} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/20" />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center opacity-10">
            <svg className="w-40 h-40 text-white" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd"/>
            </svg>
          </div>
        )}
      </div>

      {/* ── Page body ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <div className="lg:grid lg:grid-cols-[1fr_380px] lg:gap-12 items-start">

          {/* ─── LEFT: event details ─── */}
          <div className="space-y-8">

            {/* Title block */}
            <div>
              <div className="flex flex-wrap gap-2 mb-3">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${event.is_virtual ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>
                  {event.is_virtual
                    ? <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>Online Event</>
                    : <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>In-Person</>
                  }
                </span>
                {event.category && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">{event.category}</span>
                )}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 leading-tight">{event.title}</h1>
              {event.short_description && (
                <p className="mt-3 text-lg text-gray-500 leading-relaxed">{event.short_description}</p>
              )}
            </div>

            {/* Organizer card */}
            {orgName && (
              <div className="flex items-center gap-3 p-4 rounded-2xl border border-gray-200 bg-gray-50">
                {org?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={org.logo_url} alt={orgName} className="w-11 h-11 rounded-xl object-cover flex-shrink-0" />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-gray-500 mb-0.5">Organized by</p>
                  <p className="font-semibold text-gray-900 truncate">{orgName}</p>
                </div>
              </div>
            )}

            {/* Date & time */}
            <section className="rounded-2xl border border-gray-200 overflow-hidden">
              <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                </div>
                <h2 className="font-semibold text-gray-800">Date & Time</h2>
              </div>
              <div className="px-5 py-4 space-y-1">
                <p className="font-medium text-gray-900">{fmt(event.start_date)}</p>
                <p className="text-sm text-gray-500">{fmtTime(event.start_date)} – {fmtTime(event.end_date)}</p>
                {event.registration_end_date && !isEventPast && (
                  <p className="text-xs text-amber-700 font-medium mt-2">
                    ⏰ Registration closes {fmtShort(event.registration_end_date)}
                  </p>
                )}
              </div>
            </section>

            {/* Location */}
            <section className="rounded-2xl border border-gray-200 overflow-hidden">
              <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  {event.is_virtual
                    ? <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                    : <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                  }
                </div>
                <h2 className="font-semibold text-gray-800">{event.is_virtual ? 'Online Event' : 'Location'}</h2>
              </div>
              <div className="px-5 py-4">
                {event.is_virtual ? (
                  <div className="space-y-1">
                    <p className="font-medium text-gray-900">This is an online event</p>
                    {event.virtual_platform && <p className="text-sm text-gray-500">Platform: {event.virtual_platform}</p>}
                    <p className="text-xs text-gray-400 mt-1">You will receive the link to join after registration.</p>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {event.venue_name    && <p className="font-medium text-gray-900">{event.venue_name}</p>}
                    {event.venue_address && <p className="text-sm text-gray-600">{event.venue_address}</p>}
                    {(event.venue_city || event.venue_state) && (
                      <p className="text-sm text-gray-500">{[event.venue_city, event.venue_state].filter(Boolean).join(', ')}</p>
                    )}
                    {event.venue_country && <p className="text-sm text-gray-400">{event.venue_country}</p>}
                  </div>
                )}
              </div>
            </section>

            {/* About */}
            {event.description && (
              <section className="rounded-2xl border border-gray-200 overflow-hidden">
                <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                  </div>
                  <h2 className="font-semibold text-gray-800">About This Event</h2>
                </div>
                <div className="px-5 py-5 text-gray-700 text-sm leading-relaxed whitespace-pre-wrap">
                  {event.description}
                </div>
              </section>
            )}

            {/* Tags */}
            {event.tags?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {event.tags.map((t, i) => (
                  <span key={i} className="px-3 py-1 rounded-full bg-gray-100 text-gray-600 text-sm border border-gray-200">#{t}</span>
                ))}
              </div>
            )}

            {/* Contact */}
            {(event.contact_email || event.website_url) && (
              <section className="rounded-2xl border border-gray-200 p-5 space-y-2">
                <h2 className="font-semibold text-gray-800 mb-3">Contact</h2>
                {event.contact_email && (
                  <a href={`mailto:${event.contact_email}`} className="flex items-center gap-2 text-sm text-primary hover:underline">
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                    {event.contact_email}
                  </a>
                )}
                {event.website_url && (
                  <a href={event.website_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-primary hover:underline">
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
                    Visit event website ↗
                  </a>
                )}
              </section>
            )}

            {/* Mobile ticket widget */}
            <div className="lg:hidden">
              <TicketPanel {...{event, ticketTypes, selected, setQty, totalQty, subtotal, total,
                discount, discountInput, setDiscountInput, discountErr, applyingDiscount,
                applyDiscount, setDiscount, setDiscountInput: d => setDiscountInput(d),
                attendeeInfo, setAttendeeInfo, toggleChip, DIETARY, ACCESS,
                handleRegister, registering, registerLabel, isEventPast, isRegOpen, user}} />
            </div>

            {/* Footer note */}
            <div className="pt-4 border-t border-gray-100">
              <p className="text-xs text-gray-400 text-center">
                Powered by <Link href="/" className="text-primary hover:underline font-medium">At The Roc</Link> · Event management & registration
              </p>
            </div>
          </div>

          {/* ─── RIGHT: sticky ticket card (desktop) ─── */}
          <div className="hidden lg:block">
            <div className="sticky top-20">
              <TicketPanel {...{event, ticketTypes, selected, setQty, totalQty, subtotal, total,
                discount, discountInput, setDiscountInput, discountErr, applyingDiscount,
                applyDiscount, setDiscount, setDiscountInput: d => setDiscountInput(d),
                attendeeInfo, setAttendeeInfo, toggleChip, DIETARY, ACCESS,
                handleRegister, registering, registerLabel, isEventPast, isRegOpen, user}} />
            </div>
          </div>

        </div>
      </div>

      {/* ── Mobile sticky CTA bar ── */}
      {isRegOpen && !isEventPast && ticketTypes.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 shadow-lg px-4 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-500 truncate">{event.title}</p>
            <p className="text-sm font-bold text-gray-900">{priceRange(ticketTypes)}</p>
          </div>
          <button
            onClick={() => document.getElementById('ticket-panel-mobile')?.scrollIntoView({ behavior: 'smooth' })}
            className="flex-shrink-0 bg-primary text-white font-semibold px-5 py-2.5 rounded-xl text-sm shadow-md shadow-primary/20"
          >
            Get Tickets
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Ticket selection panel ───────────────────────────────────────────────────

function TicketPanel({
  event, ticketTypes, selected, setQty, totalQty, subtotal, total,
  discount, discountInput, setDiscountInput, discountErr, applyingDiscount,
  applyDiscount, setDiscount,
  attendeeInfo, setAttendeeInfo, toggleChip, DIETARY, ACCESS,
  handleRegister, registering, registerLabel,
  isEventPast, isRegOpen, user
}) {
  const removeDiscount = () => { setDiscount(null); setDiscountInput('') }
  const allFree = ticketTypes.length > 0 && ticketTypes.every(t => t.price === 0)

  return (
    <div id="ticket-panel-mobile" className="rounded-2xl border border-gray-200 shadow-sm overflow-hidden bg-white">

      {/* Panel header */}
      <div className="px-5 py-4 bg-gradient-to-r from-primary/5 to-secondary/5 border-b border-gray-100">
        <div className="text-xs text-gray-500 mb-0.5 font-medium uppercase tracking-wide">
          {isEventPast ? 'Event Ended' : isRegOpen ? 'Registration Open' : 'Registration Closed'}
        </div>
        <div className="font-bold text-gray-900 text-lg">
          {(() => {
            if (!ticketTypes.length) return 'No tickets yet'
            const prices = ticketTypes.map(t => t.price)
            const min = Math.min(...prices), max = Math.max(...prices)
            if (min === 0 && max === 0) return 'Free Event'
            if (min === 0) return `Free – $${max.toFixed(2)}`
            if (min === max) return `$${min.toFixed(2)} per ticket`
            return `$${min.toFixed(2)} – $${max.toFixed(2)}`
          })()}
        </div>
      </div>

      <div className="p-5 space-y-4">

        {isEventPast ? (
          <div className="text-center py-6">
            <div className="text-5xl mb-3">📅</div>
            <p className="font-semibold text-gray-700">This event has ended</p>
            <Link href="/browse" className="mt-4 inline-block text-sm text-primary hover:underline">Browse upcoming events →</Link>
          </div>

        ) : !isRegOpen ? (
          <div className="text-center py-6">
            <div className="text-5xl mb-3">🔒</div>
            <p className="font-semibold text-gray-700">Registration is closed</p>
            {event.registration_start_date && new Date(event.registration_start_date) > new Date() && (
              <p className="text-sm text-gray-500 mt-2">
                Opens {new Date(event.registration_start_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              </p>
            )}
          </div>

        ) : ticketTypes.length === 0 ? (
          <p className="text-center text-gray-500 py-6">No tickets have been added yet.</p>

        ) : (
          <>
            {/* Ticket list */}
            <div className="space-y-3">
              {ticketTypes.map(t => {
                const qty = selected[t.id] || 0
                const remaining = t.quantity_available != null ? t.quantity_available - (t.quantity_sold || 0) : null
                const soldOut = remaining !== null && remaining <= 0
                return (
                  <div key={t.id} className={`rounded-xl border p-4 transition-colors ${soldOut ? 'opacity-50 bg-gray-50 border-gray-200' : qty > 0 ? 'border-primary/40 bg-primary/5' : 'border-gray-200 hover:border-gray-300'}`}>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-gray-900">{t.name}</p>
                        {t.description && <p className="text-xs text-gray-500 mt-0.5 leading-snug">{t.description}</p>}
                        {remaining !== null && remaining > 0 && remaining <= 10 && (
                          <p className="text-xs text-amber-600 font-semibold mt-1">Only {remaining} left!</p>
                        )}
                        {remaining !== null && remaining > 10 && (
                          <p className="text-xs text-gray-400 mt-1">{remaining} available</p>
                        )}
                      </div>
                      <p className="font-bold text-sm text-gray-900 flex-shrink-0">{t.price === 0 ? 'Free' : `$${Number(t.price).toFixed(2)}`}</p>
                    </div>
                    {t.includes_items?.length > 0 && (
                      <ul className="text-xs text-gray-500 mb-3 space-y-0.5">
                        {t.includes_items.map((item, i) => <li key={i} className="flex items-center gap-1"><span className="text-green-500">✓</span>{item}</li>)}
                      </ul>
                    )}
                    {soldOut ? (
                      <span className="inline-block text-xs font-semibold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">Sold out</span>
                    ) : (
                      <div className="flex items-center gap-3">
                        <button onClick={() => setQty(t.id, qty - 1)} disabled={qty === 0}
                          className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center font-bold text-gray-600 hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-lg leading-none">−</button>
                        <span className="w-5 text-center font-semibold text-gray-900 text-sm">{qty}</span>
                        <button onClick={() => setQty(t.id, qty + 1)}
                          disabled={remaining !== null && qty >= remaining}
                          className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center font-bold text-gray-600 hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-lg leading-none">+</button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Additional info + discount — only when tickets selected */}
            {totalQty > 0 && (
              <>
                {/* Additional info — in-person only */}
                {!event.is_virtual && (
                  <details className="group rounded-xl border border-gray-200">
                    <summary className="cursor-pointer list-none flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-xl select-none transition-colors">
                      <span>Additional Info <span className="text-gray-400 text-xs font-normal">(optional)</span></span>
                      <svg className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/></svg>
                    </summary>
                    <div className="px-4 pb-4 pt-2 space-y-4 border-t border-gray-100">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Dietary restrictions</label>
                        <div className="flex flex-wrap gap-1.5">
                          {DIETARY.map(opt => {
                            const on = attendeeInfo.dietary_restrictions.includes(opt)
                            return <button type="button" key={opt} onClick={() => toggleChip('dietary_restrictions', opt)}
                              className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${on ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'}`}>{opt}</button>
                          })}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Accessibility needs</label>
                        <div className="flex flex-wrap gap-1.5">
                          {ACCESS.map(opt => {
                            const on = attendeeInfo.accessibility_needs.includes(opt)
                            return <button type="button" key={opt} onClick={() => toggleChip('accessibility_needs', opt)}
                              className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${on ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'}`}>{opt}</button>
                          })}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Special requirements</label>
                        <textarea value={attendeeInfo.special_requirements}
                          onChange={e => setAttendeeInfo({ ...attendeeInfo, special_requirements: e.target.value })}
                          rows={2} placeholder="Anything else?" className="input text-sm w-full" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Emergency contact</label>
                          <input type="text" value={attendeeInfo.emergency_contact_name}
                            onChange={e => setAttendeeInfo({ ...attendeeInfo, emergency_contact_name: e.target.value })}
                            placeholder="Name" className="input text-sm w-full" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Phone</label>
                          <input type="tel" value={attendeeInfo.emergency_contact_phone}
                            onChange={e => setAttendeeInfo({ ...attendeeInfo, emergency_contact_phone: e.target.value })}
                            placeholder="+1 555 000" className="input text-sm w-full" />
                        </div>
                      </div>
                    </div>
                  </details>
                )}

                {/* Discount code — hidden for free events */}
                {!allFree && (
                  <div className="border-t border-gray-100 pt-4">
                    {discount ? (
                      <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-3 py-2.5 text-sm">
                        <div className="min-w-0">
                          <span className="font-semibold text-green-800">{discount.code}</span>
                          <span className="text-green-700"> applied</span>
                          {discount.description && <span className="text-green-600 text-xs"> · {discount.description}</span>}
                        </div>
                        <button onClick={removeDiscount} className="text-green-600 hover:text-green-900 text-xs ml-2 flex-shrink-0">✕ Remove</button>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Discount / promo code</label>
                        <div className="flex gap-2">
                          <input type="text" value={discountInput}
                            onChange={e => setDiscountInput(e.target.value.toUpperCase())}
                            onKeyDown={e => e.key === 'Enter' && applyDiscount()}
                            placeholder="CODE" className="input flex-1 text-sm font-mono tracking-widest" />
                          <button onClick={applyDiscount} disabled={applyingDiscount || !discountInput.trim()}
                            className="btn-outline text-sm px-3 disabled:opacity-50">{applyingDiscount ? '…' : 'Apply'}</button>
                        </div>
                        {discountErr && <p className="mt-1 text-xs text-red-600">{discountErr}</p>}
                      </div>
                    )}
                  </div>
                )}

                {/* Order summary */}
                <div className="border-t border-gray-100 pt-4 space-y-2">
                  {(discount || taxEnabled) && (
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>Subtotal</span>
                      <span className={discount ? 'line-through' : ''}>${subtotal.toFixed(2)}</span>
                    </div>
                  )}
                  {discount && (
                    <div className="flex justify-between text-sm font-medium text-green-700">
                      <span>Discount ({discount.code})</span>
                      <span>−${(subtotal - preTaxTotal).toFixed(2)}</span>
                    </div>
                  )}
                  {discount && taxEnabled && (
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>After discount</span>
                      <span>${preTaxTotal.toFixed(2)}</span>
                    </div>
                  )}
                  {taxEnabled && preTaxTotal > 0 && (
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>{event.tax_label || 'Tax'} ({event.tax_rate}%)</span>
                      <span>${taxAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-base text-gray-900">
                    <span>Total · {totalQty} ticket{totalQty !== 1 ? 's' : ''}</span>
                    <span>{total === 0 ? 'Free' : `$${total.toFixed(2)}`}</span>
                  </div>
                </div>
              </>
            )}

            {/* CTA button */}
            <button
              onClick={handleRegister}
              disabled={registering || totalQty === 0}
              className={`w-full py-3.5 rounded-xl font-bold text-sm transition-all ${
                totalQty > 0 && !registering
                  ? 'bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/25 hover:shadow-primary/35 active:scale-[0.98]'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
            >
              {registerLabel}
            </button>

            {!user && totalQty > 0 && (
              <p className="text-xs text-gray-400 text-center">
                You&apos;ll be prompted to sign in before completing your registration
              </p>
            )}

            {/* Trust signals */}
            <div className="flex items-center justify-center gap-4 pt-1 border-t border-gray-100">
              <span className="flex items-center gap-1 text-xs text-gray-400">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
                Secure checkout
              </span>
              <span className="flex items-center gap-1 text-xs text-gray-400">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                Instant confirmation
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
