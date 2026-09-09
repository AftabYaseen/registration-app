'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import { useI18n } from '@/lib/i18n'

// ─── helpers ────────────────────────────────────────────────────────────────

function formatDate(dateString, opts = {}) {
  return new Date(dateString).toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    ...opts
  })
}

function formatTime(dateString) {
  return new Date(dateString).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
  })
}

function formatPrice(price) {
  if (price === 0) return 'Free'
  return `$${Number(price).toFixed(2)}`
}

// ─── sub-components ─────────────────────────────────────────────────────────

function InfoRow({ icon, children }) {
  return (
    <div className="flex gap-4 items-start">
      <div className="mt-0.5 w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary">
        {icon}
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

function ShareButton({ event }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <button
      onClick={copy}
      className="flex items-center gap-2 text-sm text-gray-600 hover:text-primary transition-colors"
    >
      {copied ? (
        <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
      ) : (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
      )}
      {copied ? 'Copied!' : 'Share'}
    </button>
  )
}

// ─── main page ───────────────────────────────────────────────────────────────

export default function EventDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const { t } = useI18n()

  const [event, setEvent] = useState(null)
  const [ticketTypes, setTicketTypes] = useState([])
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [registering, setRegistering] = useState(false)
  const [selectedTickets, setSelectedTickets] = useState({})

  // Additional-info state (only shown for in-person events)
  const [attendeeInfo, setAttendeeInfo] = useState({
    dietary_restrictions: [],
    accessibility_needs: [],
    special_requirements: '',
    emergency_contact_name: '',
    emergency_contact_phone: ''
  })

  // Sessions / schedule
  const [sessions, setSessions] = useState([])

  // Custom form fields
  const [customFields, setCustomFields] = useState([])
  const [customFieldValues, setCustomFieldValues] = useState({})

  // Add-ons
  const [addons, setAddons] = useState([])
  const [selectedAddons, setSelectedAddons] = useState({})

  const toggleAddon = (addonId) => {
    setSelectedAddons(prev => ({ ...prev, [addonId]: !prev[addonId] }))
  }

  const addonTotal = addons
    .filter(a => selectedAddons[a.id])
    .reduce((s, a) => s + Number(a.price), 0)

  // Discount
  const [discountCodeInput, setDiscountCodeInput] = useState('')
  const [discount, setDiscount] = useState(null)
  const [discountError, setDiscountError] = useState('')
  const [applyingDiscount, setApplyingDiscount] = useState(false)

  const DIETARY_OPTIONS = ['Vegetarian', 'Vegan', 'Gluten-free', 'Halal', 'Kosher', 'Dairy-free', 'Nut allergy']
  const ACCESSIBILITY_OPTIONS = ['Wheelchair access', 'Sign language interpretation', 'Large print materials', 'Hearing assistance']

  const toggleChip = (field, value) => {
    setAttendeeInfo(prev => {
      const arr = prev[field] || []
      return { ...prev, [field]: arr.includes(value) ? arr.filter(v => v !== value) : [...arr, value] }
    })
  }

  // ── data ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    async function init() {
      try {
        const currentUser = await getCurrentUser()
        setUser(currentUser)
        if (currentUser) {
          const profile = await getUserProfile(currentUser.id)
          setUserRole(profile?.role)
        }
        const supabase = createClient()
        const { data: ev } = await supabase.from('events').select('*').eq('id', params.id).single()
        if (ev) setEvent(ev)
        const { data: tix } = await supabase
          .from('ticket_types').select('*').eq('event_id', params.id)
          .eq('is_active', true).order('price', { ascending: true })
        setTicketTypes(tix || [])

        // Load add-ons (non-fatal — if table doesn't exist yet, just skip)
        try {
          const addonsRes = await fetch(`/api/events/${params.id}/addons`)
          if (addonsRes.ok) {
            const addonsData = await addonsRes.json()
            setAddons(addonsData.addons || [])
          }
        } catch {}

        // Load sessions / agenda (non-fatal)
        try {
          const sessRes = await fetch(`/api/events/${params.id}/sessions`)
          if (sessRes.ok) {
            const sessData = await sessRes.json()
            setSessions(sessData.sessions || [])
          }
        } catch {}

        // Load custom fields (non-fatal)
        try {
          const cfRes = await fetch(`/api/events/${params.id}/custom-fields`)
          if (cfRes.ok) {
            const cfData = await cfRes.json()
            setCustomFields(cfData.fields || [])
          }
        } catch {}
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [params.id])

  // ── ticket logic ──────────────────────────────────────────────────────────

  const setQty = (id, qty) => {
    setSelectedTickets(prev => ({ ...prev, [id]: Math.max(0, qty) }))
    // Reset discount whenever tickets change
    setDiscount(null)
    setDiscountError('')
  }

  const totalQty = Object.values(selectedTickets).reduce((s, q) => s + q, 0)

  const subtotal = Object.entries(selectedTickets).reduce((s, [id, q]) => {
    const t = ticketTypes.find(x => x.id === id)
    return s + (t?.price || 0) * q
  }, 0)

  const preTaxTotal = (discount ? Number(discount.final_total) : subtotal) + addonTotal
  const taxEnabled = event?.tax_enabled && (parseFloat(event?.tax_rate) || 0) > 0
  const taxAmount = taxEnabled ? preTaxTotal * (parseFloat(event.tax_rate) / 100) : 0
  const displayTotal = preTaxTotal + taxAmount

  const selectedItems = Object.entries(selectedTickets)
    .filter(([, q]) => q > 0)
    .map(([ticket_type_id, quantity]) => ({ ticket_type_id, quantity }))

  // ── discount ──────────────────────────────────────────────────────────────

  const applyDiscount = async () => {
    setDiscountError('')
    setDiscount(null)
    const code = discountCodeInput.trim()
    if (!code) return
    if (selectedItems.length === 0) { setDiscountError('Select at least one ticket first'); return }
    setApplyingDiscount(true)
    try {
      const res = await fetch('/api/discount-codes/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ event_id: params.id, code, items: selectedItems })
      })
      const body = await res.json()
      if (!res.ok || body.valid === false) { setDiscountError(body.error || 'Code not valid'); return }
      setDiscount(body)
    } catch { setDiscountError('Could not check this code — try again') }
    finally { setApplyingDiscount(false) }
  }

  const removeDiscount = () => { setDiscount(null); setDiscountCodeInput(''); setDiscountError('') }

  // ── register ──────────────────────────────────────────────────────────────

  const handleRegister = async () => {
    if (!user) { router.push('/login?redirectTo=' + encodeURIComponent(window.location.pathname)); return }
    if (totalQty === 0) return
    setRegistering(true)
    try {
      // 1. Create registration(s)
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          event_id: params.id,
          items: selectedItems,
          attendee_info: {
            ...attendeeInfo,
            selected_addons: addons
              .filter(a => selectedAddons[a.id])
              .map(a => ({ id: a.id, name: a.name, price: a.price }))
          },
          custom_field_responses: Object.keys(customFieldValues).length > 0 ? customFieldValues : undefined,
          discount_code: discount?.code
        })
      })
      const body = await res.json()
      if (!res.ok) { alert(body.error || 'Registration failed. Please try again.'); return }

      // 2. If payment is needed, redirect to the appropriate checkout
      if (body.requires_payment) {
        const regIds = body.registrations.map(r => r.id)
        const checkoutEndpoint = body.payment_processor === 'authorizenet'
          ? '/api/authorizenet/checkout'
          : '/api/stripe/connect/checkout'
        const checkoutRes = await fetch(checkoutEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ registration_ids: regIds })
        })
        const checkoutData = await checkoutRes.json()
        if (!checkoutRes.ok) {
          alert(checkoutData.error || 'Payment setup failed. Please try again.')
          return
        }
        window.location.href = checkoutData.url
        return
      }

      // 3. Free ticket — go straight to confirmation
      const firstId = body.registrations?.[0]?.id
      router.push(firstId ? `/registrations/${firstId}/confirmation` : '/registrations')
    } catch { alert('Registration failed. Please try again.') }
    finally { setRegistering(false) }
  }

  // ── derived state ─────────────────────────────────────────────────────────

  const isEventPast = event && new Date(event.start_date) < new Date()
  const isRegistrationOpen = (() => {
    if (!event) return false
    const now = new Date()
    if (event.registration_start_date && now < new Date(event.registration_start_date)) return false
    if (event.registration_end_date && now > new Date(event.registration_end_date)) return false
    return event.status === 'registration_open' || event.status === 'published'
  })()

  const priceRange = (() => {
    if (!ticketTypes.length) return null
    const prices = ticketTypes.map(t => t.price)
    const min = Math.min(...prices)
    const max = Math.max(...prices)
    if (min === 0 && max === 0) return 'Free'
    if (min === 0) return `Free – $${max.toFixed(2)}`
    if (min === max) return `$${min.toFixed(2)}`
    return `$${min.toFixed(2)} – $${max.toFixed(2)}`
  })()

  // ── register button label ─────────────────────────────────────────────────

  const registerLabel = (() => {
    if (registering) return 'Processing…'
    if (totalQty === 0) return t('event.selectTickets')
    if (displayTotal === 0) return t('event.registerFree')
    return `${t('event.register')} — $${displayTotal.toFixed(2)}`
  })()

  // ── loading / not-found ───────────────────────────────────────────────────

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <LoadingSpinner size="lg" />
    </div>
  )

  if (!event) return (
    <div className="min-h-screen flex items-center justify-center flex-col gap-4">
      <h1 className="text-2xl font-bold text-gray-900">Event Not Found</h1>
      <Link href="/events" className="btn-primary">Browse Events</Link>
    </div>
  )

  // ── page ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50">

      {/* ── sticky top bar ── */}
      <div className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <Link
            href={userRole === 'organizer' ? '/organizer/events' : '/events'}
            className="flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-primary transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Events
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href={`/e/${event.id}`}
              target="_blank"
              className="flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-primary transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              Public page ↗
            </Link>
            <ShareButton event={event} />
          </div>
        </div>
      </div>

      {/* ── hero banner ── */}
      <div className="w-full h-72 sm:h-96 relative overflow-hidden bg-gradient-to-br from-primary to-secondary">
        {event.featured_image_url || event.banner_image_url ? (
          <img
            src={event.banner_image_url || event.featured_image_url}
            alt={event.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center opacity-20">
            <svg className="w-32 h-32 text-white" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
            </svg>
          </div>
        )}
        {/* Gradient overlay for text legibility if image present */}
        {(event.featured_image_url || event.banner_image_url) && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        )}
      </div>

      {/* ── main layout ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="lg:grid lg:grid-cols-[1fr_360px] lg:gap-10 items-start">

          {/* ───────── LEFT COLUMN ───────── */}
          <div className="space-y-8">

            {/* Title + badges */}
            <div>
              <div className="flex flex-wrap gap-2 mb-3">
                <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${
                  event.is_virtual ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                }`}>
                  {event.is_virtual ? (
                    <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg> Online Event</>
                  ) : (
                    <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg> In-Person</>
                  )}
                </span>
                {event.category && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-secondary/10 text-secondary-700">{event.category}</span>
                )}
                {event.status === 'published' && priceRange && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600">{priceRange}</span>
                )}
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 leading-tight">{event.title}</h1>
              {event.short_description && (
                <p className="mt-3 text-lg text-gray-600">{event.short_description}</p>
              )}
            </div>

            {/* Date & time */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              <h2 className="text-base font-semibold text-gray-900 mb-4">Date & Time</h2>
              <div className="space-y-3">
                <InfoRow icon={
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                }>
                  <p className="font-medium text-gray-900">{formatDate(event.start_date)}</p>
                  <p className="text-sm text-gray-500">{formatTime(event.start_date)} — {formatTime(event.end_date)}</p>
                </InfoRow>
                {event.registration_end_date && !isEventPast && (
                  <InfoRow icon={
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  }>
                    <p className="text-sm text-gray-600">Registration closes <strong>{formatDate(event.registration_end_date, { month: 'short', day: 'numeric', year: 'numeric' })}</strong></p>
                  </InfoRow>
                )}
              </div>
            </div>

            {/* Location */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                {event.is_virtual ? t('event.virtual') : t('event.location')}
              </h2>
              {event.is_virtual ? (
                <InfoRow icon={
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                }>
                  <p className="font-medium text-gray-900">This is an online event</p>
                  {event.virtual_platform && (
                    <p className="text-sm text-gray-500 mt-0.5">Platform: {event.virtual_platform}</p>
                  )}
                  <p className="text-xs text-gray-400 mt-1">A link will be provided upon registration</p>
                </InfoRow>
              ) : (
                <InfoRow icon={
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                }>
                  {event.venue_name && <p className="font-medium text-gray-900">{event.venue_name}</p>}
                  {event.venue_address && <p className="text-sm text-gray-600">{event.venue_address}</p>}
                  {(event.venue_city || event.venue_state) && (
                    <p className="text-sm text-gray-500">
                      {[event.venue_city, event.venue_state].filter(Boolean).join(', ')}
                    </p>
                  )}
                </InfoRow>
              )}
            </div>

            {/* About this event */}
            {event.description && (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                <h2 className="text-base font-semibold text-gray-900 mb-4">{t('event.about')}</h2>
                <div className="prose prose-sm max-w-none text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {event.description}
                </div>
              </div>
            )}

            {/* Schedule / Sessions */}
            {sessions.length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                <h2 className="text-base font-semibold text-gray-900 mb-4">{t('event.schedule')}</h2>
                <div className="space-y-3">
                  {sessions.map(s => {
                    const start = s.starts_at ? new Date(s.starts_at) : null
                    const end = s.ends_at ? new Date(s.ends_at) : null
                    const mins = start && end ? Math.round((end - start) / 60000) : null
                    const dur = mins ? (mins < 60 ? `${mins}m` : `${Math.floor(mins/60)}h${mins%60 ? ` ${mins%60}m` : ''}`) : null
                    const typeColors = {
                      talk: 'bg-blue-50 text-blue-700',
                      workshop: 'bg-purple-50 text-purple-700',
                      panel: 'bg-teal-50 text-teal-700',
                      keynote: 'bg-yellow-50 text-yellow-800',
                      break: 'bg-gray-50 text-gray-500',
                      other: 'bg-gray-50 text-gray-600',
                    }
                    return (
                      <div key={s.id} className="flex gap-4 py-3 border-b border-gray-100 last:border-0">
                        <div className="w-28 shrink-0 text-right">
                          {start && (
                            <p className="text-xs font-medium text-gray-900">
                              {start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                            </p>
                          )}
                          {dur && <p className="text-xs text-gray-400">{dur}</p>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                            <p className="text-sm font-semibold text-gray-900">{s.title}</p>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${typeColors[s.session_type] || typeColors.other}`}>
                              {s.session_type}
                            </span>
                          </div>
                          {s.location && <p className="text-xs text-gray-500">📍 {s.location}</p>}
                          {s.description && <p className="text-xs text-gray-500 mt-0.5">{s.description}</p>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Tags */}
            {event.tags && event.tags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {event.tags.map((tag, i) => (
                  <span key={i} className="px-3 py-1 bg-gray-100 text-gray-600 text-sm rounded-full">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Contact */}
            {(event.contact_email || event.website_url) && (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                <h2 className="text-base font-semibold text-gray-900 mb-3">Contact & Links</h2>
                <div className="space-y-2">
                  {event.contact_email && (
                    <a href={`mailto:${event.contact_email}`} className="flex items-center gap-2 text-sm text-primary hover:underline">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                      {event.contact_email}
                    </a>
                  )}
                  {event.website_url && (
                    <a href={event.website_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-primary hover:underline">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                      Event Website ↗
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* ── mobile: registration panel (below content on mobile) ── */}
            <div className="lg:hidden">
              <RegistrationPanel
                event={event}
                ticketTypes={ticketTypes}
                selectedTickets={selectedTickets}
                setQty={setQty}
                totalQty={totalQty}
                subtotal={subtotal}
                displayTotal={displayTotal}
                discount={discount}
                discountCodeInput={discountCodeInput}
                setDiscountCodeInput={setDiscountCodeInput}
                discountError={discountError}
                applyingDiscount={applyingDiscount}
                applyDiscount={applyDiscount}
                removeDiscount={removeDiscount}
                attendeeInfo={attendeeInfo}
                setAttendeeInfo={setAttendeeInfo}
                toggleChip={toggleChip}
                DIETARY_OPTIONS={DIETARY_OPTIONS}
                ACCESSIBILITY_OPTIONS={ACCESSIBILITY_OPTIONS}
                addons={addons}
                selectedAddons={selectedAddons}
                toggleAddon={toggleAddon}
                handleRegister={handleRegister}
                registering={registering}
                registerLabel={registerLabel}
                isEventPast={isEventPast}
                isRegistrationOpen={isRegistrationOpen}
                user={user}
              />
            </div>
          </div>

          {/* ───────── RIGHT COLUMN (desktop sticky) ───────── */}
          <div className="hidden lg:block">
            <div className="sticky top-20">
              <RegistrationPanel
                event={event}
                ticketTypes={ticketTypes}
                selectedTickets={selectedTickets}
                setQty={setQty}
                totalQty={totalQty}
                subtotal={subtotal}
                displayTotal={displayTotal}
                discount={discount}
                discountCodeInput={discountCodeInput}
                setDiscountCodeInput={setDiscountCodeInput}
                discountError={discountError}
                applyingDiscount={applyingDiscount}
                applyDiscount={applyDiscount}
                removeDiscount={removeDiscount}
                attendeeInfo={attendeeInfo}
                setAttendeeInfo={setAttendeeInfo}
                toggleChip={toggleChip}
                DIETARY_OPTIONS={DIETARY_OPTIONS}
                ACCESSIBILITY_OPTIONS={ACCESSIBILITY_OPTIONS}
                addons={addons}
                selectedAddons={selectedAddons}
                toggleAddon={toggleAddon}
                handleRegister={handleRegister}
                registering={registering}
                registerLabel={registerLabel}
                isEventPast={isEventPast}
                isRegistrationOpen={isRegistrationOpen}
                user={user}
              />
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}

// ─── Registration Panel (shared between mobile inline + desktop sticky) ──────

function RegistrationPanel({
  event, ticketTypes,
  selectedTickets, setQty,
  totalQty, subtotal, displayTotal,
  discount, discountCodeInput, setDiscountCodeInput,
  discountError, applyingDiscount, applyDiscount, removeDiscount,
  attendeeInfo, setAttendeeInfo, toggleChip,
  DIETARY_OPTIONS, ACCESSIBILITY_OPTIONS,
  addons, selectedAddons, toggleAddon,
  handleRegister, registering, registerLabel,
  isEventPast, isRegistrationOpen, user
}) {
  const router = useRouter()
  const { t: i18n } = useI18n()
  const [waitlistStatus, setWaitlistStatus] = useState({}) // { [ticketTypeId]: 'idle' | 'joining' | 'joined' | 'error' }

  const joinWaitlist = async (ticketTypeId) => {
    if (!user) { router.push(`/login?redirectTo=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname : '')}`); return }
    setWaitlistStatus(s => ({ ...s, [ticketTypeId]: 'joining' }))
    try {
      const res = await fetch(`/api/events/${event.id}/waitlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ticket_type_id: ticketTypeId, quantity: 1 })
      })
      setWaitlistStatus(s => ({ ...s, [ticketTypeId]: res.ok ? 'joined' : 'error' }))
    } catch {
      setWaitlistStatus(s => ({ ...s, [ticketTypeId]: 'error' }))
    }
  }
  const formatDate = (d, opts = {}) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...opts })

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-gray-100">
        <div className="text-sm text-gray-500 mb-0.5">{formatDate(event.start_date)}</div>
        <div className="text-lg font-bold text-gray-900">{event.title}</div>
      </div>

      <div className="p-5 space-y-4">

        {isEventPast ? (
          <div className="text-center py-4">
            <div className="text-4xl mb-2">📅</div>
            <p className="font-medium text-gray-700">This event has ended</p>
            <Link href="/events" className="mt-3 inline-block text-sm text-primary hover:underline">Browse upcoming events →</Link>
          </div>

        ) : !isRegistrationOpen ? (
          <div className="text-center py-4">
            <div className="text-4xl mb-2">🔒</div>
            <p className="font-medium text-gray-700">Registration not open</p>
            {event.registration_start_date && (
              <p className="text-sm text-gray-500 mt-1">Opens {formatDate(event.registration_start_date)}</p>
            )}
          </div>

        ) : ticketTypes.length === 0 ? (
          <p className="text-center text-gray-500 py-4">No tickets available yet.</p>

        ) : (
          <>
            {/* Ticket list */}
            <div className="space-y-3">
              {ticketTypes.map(t => {
                const qty = selectedTickets[t.id] || 0
                const remaining = t.quantity_available
                  ? t.quantity_available - (t.quantity_sold || 0)
                  : null
                const soldOut = remaining !== null && remaining <= 0
                return (
                  <div key={t.id} className={`rounded-xl border p-4 transition-colors ${soldOut ? 'opacity-50 bg-gray-50' : qty > 0 ? 'border-primary/40 bg-primary/5' : 'border-gray-200'}`}>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 text-sm">{t.name}</p>
                        {t.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{t.description}</p>}
                        {remaining !== null && remaining <= 10 && !soldOut && (
                          <p className="text-xs text-amber-600 font-medium mt-1">Only {remaining} left!</p>
                        )}
                        {remaining !== null && remaining > 10 && (
                          <p className="text-xs text-gray-400 mt-1">{remaining} available</p>
                        )}
                        {/* No "Unlimited" shown when there's no cap */}
                      </div>
                      <div className="flex-shrink-0 text-right">
                        <p className="font-bold text-gray-900 text-sm">{t.price === 0 ? 'Free' : `$${Number(t.price).toFixed(2)}`}</p>
                      </div>
                    </div>

                    {t.includes_items?.length > 0 && (
                      <ul className="text-xs text-gray-500 mb-3 space-y-0.5">
                        {t.includes_items.map((item, i) => <li key={i}>✓ {item}</li>)}
                      </ul>
                    )}

                    {soldOut ? (
                      <div className="mt-2">
                        {waitlistStatus[t.id] === 'joined' ? (
                          <p className="text-xs font-semibold text-green-600">✓ You&apos;re on the waitlist</p>
                        ) : (
                          <button
                            onClick={() => joinWaitlist(t.id)}
                            disabled={waitlistStatus[t.id] === 'joining'}
                            className="text-xs font-semibold text-amber-600 border border-amber-300 rounded-lg px-3 py-1.5 hover:bg-amber-50 transition-colors disabled:opacity-50"
                          >
                            {waitlistStatus[t.id] === 'joining' ? 'Joining…' : waitlistStatus[t.id] === 'error' ? 'Try again' : i18n('event.joinWaitlist')}
                          </button>
                        )}
                        <p className="text-xs text-red-500 font-medium mt-1">{i18n('event.soldOut')}</p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => setQty(t.id, qty - 1)}
                          disabled={qty === 0}
                          className="w-7 h-7 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-sm font-bold"
                        >−</button>
                        <span className="w-5 text-center text-sm font-semibold text-gray-900">{qty}</span>
                        <button
                          onClick={() => setQty(t.id, qty + 1)}
                          disabled={remaining !== null && qty >= remaining}
                          className="w-7 h-7 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-sm font-bold"
                        >+</button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Only show additional info + discount when tickets are selected */}
            {totalQty > 0 && (
              <>
                {/* Additional info — IN-PERSON ONLY */}
                {!event.is_virtual && (
                  <details className="group rounded-xl border border-gray-200 overflow-hidden">
                    <summary className="cursor-pointer list-none flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-800 hover:bg-gray-50 transition-colors select-none">
                      <span>Additional Information <span className="text-gray-400 font-normal text-xs">(optional)</span></span>
                      <svg className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </summary>
                    <div className="px-4 pb-4 pt-1 space-y-4 bg-gray-50/50">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-2">{i18n('registration.dietaryRestrictions')}</label>
                        <div className="flex flex-wrap gap-1.5">
                          {DIETARY_OPTIONS.map(opt => {
                            const active = attendeeInfo.dietary_restrictions.includes(opt)
                            return (
                              <button type="button" key={opt} onClick={() => toggleChip('dietary_restrictions', opt)}
                                className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'}`}>
                                {opt}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-2">Accessibility needs</label>
                        <div className="flex flex-wrap gap-1.5">
                          {ACCESSIBILITY_OPTIONS.map(opt => {
                            const active = attendeeInfo.accessibility_needs.includes(opt)
                            return (
                              <button type="button" key={opt} onClick={() => toggleChip('accessibility_needs', opt)}
                                className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'}`}>
                                {opt}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-2">{i18n('registration.specialRequirements')}</label>
                        <textarea value={attendeeInfo.special_requirements} onChange={e => setAttendeeInfo({ ...attendeeInfo, special_requirements: e.target.value })}
                          rows={2} placeholder="Anything else the organizer should know?" className="input text-sm w-full" />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">{i18n('registration.emergencyContactName')}</label>
                          <input type="text" value={attendeeInfo.emergency_contact_name} onChange={e => setAttendeeInfo({ ...attendeeInfo, emergency_contact_name: e.target.value })} className="input text-sm w-full" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">{i18n('registration.emergencyContactPhone')}</label>
                          <input type="tel" value={attendeeInfo.emergency_contact_phone} onChange={e => setAttendeeInfo({ ...attendeeInfo, emergency_contact_phone: e.target.value })} className="input text-sm w-full" />
                        </div>
                      </div>
                    </div>
                  </details>
                )}

                {/* Custom fields */}
                {customFields.length > 0 && (
                  <div className="border-t border-gray-100 pt-4 space-y-3">
                    <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Additional information</p>
                    {customFields.map(cf => (
                      <div key={cf.id}>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {cf.label}
                          {cf.required && <span className="text-red-500 ml-0.5">*</span>}
                        </label>
                        {cf.field_type === 'textarea' ? (
                          <textarea
                            value={customFieldValues[cf.field_key] || ''}
                            onChange={e => setCustomFieldValues(v => ({ ...v, [cf.field_key]: e.target.value }))}
                            placeholder={cf.placeholder || ''}
                            rows={3}
                            required={cf.required}
                            className="input text-sm w-full"
                          />
                        ) : cf.field_type === 'checkbox' ? (
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!!customFieldValues[cf.field_key]}
                              onChange={e => setCustomFieldValues(v => ({ ...v, [cf.field_key]: e.target.checked }))}
                              className="rounded border-gray-300"
                            />
                            <span className="text-sm text-gray-700">{cf.placeholder || 'Yes'}</span>
                          </label>
                        ) : cf.field_type === 'select' ? (
                          <select
                            value={customFieldValues[cf.field_key] || ''}
                            onChange={e => setCustomFieldValues(v => ({ ...v, [cf.field_key]: e.target.value }))}
                            required={cf.required}
                            className="input text-sm w-full"
                          >
                            <option value="">Select…</option>
                            {(cf.options || []).map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : cf.field_type === 'multiselect' ? (
                          <div className="flex flex-wrap gap-2">
                            {(cf.options || []).map(opt => {
                              const selected = (customFieldValues[cf.field_key] || []).includes(opt)
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => {
                                    const cur = customFieldValues[cf.field_key] || []
                                    setCustomFieldValues(v => ({
                                      ...v,
                                      [cf.field_key]: selected ? cur.filter(o => o !== opt) : [...cur, opt]
                                    }))
                                  }}
                                  className={`px-3 py-1 rounded-full text-xs border transition-colors ${selected ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 border-gray-300 hover:border-primary'}`}
                                >
                                  {opt}
                                </button>
                              )
                            })}
                          </div>
                        ) : (
                          <input
                            type={cf.field_type === 'email' ? 'email' : cf.field_type === 'phone' ? 'tel' : cf.field_type === 'number' ? 'number' : cf.field_type === 'date' ? 'date' : 'text'}
                            value={customFieldValues[cf.field_key] || ''}
                            onChange={e => setCustomFieldValues(v => ({ ...v, [cf.field_key]: e.target.value }))}
                            placeholder={cf.placeholder || ''}
                            required={cf.required}
                            className="input text-sm w-full"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Add-ons */}
                {addons.length > 0 && (
                  <div className="border-t border-gray-100 pt-4">
                    <p className="text-xs font-medium text-gray-700 mb-2">Optional add-ons</p>
                    <div className="space-y-2">
                      {addons.map(addon => {
                        const available = addon.quantity_available === null
                          ? true
                          : (addon.quantity_available - (addon.quantity_sold || 0)) > 0
                        return (
                          <label key={addon.id} className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                            selectedAddons[addon.id]
                              ? 'border-primary/40 bg-primary/5'
                              : available ? 'border-gray-200 hover:border-gray-300' : 'border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed'
                          }`}>
                            <input
                              type="checkbox"
                              checked={!!selectedAddons[addon.id]}
                              onChange={() => available && toggleAddon(addon.id)}
                              disabled={!available}
                              className="mt-0.5 rounded text-primary"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900">{addon.name}</p>
                              {addon.description && <p className="text-xs text-gray-500">{addon.description}</p>}
                              {!available && <p className="text-xs text-red-500 mt-0.5">{i18n('event.soldOut')}</p>}
                            </div>
                            <span className="text-sm font-semibold text-gray-900 flex-shrink-0">
                              {addon.price === 0 ? 'Free' : `+$${Number(addon.price).toFixed(2)}`}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Discount code */}
                <div className="border-t border-gray-100 pt-4">
                  {discount ? (
                    <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-3 py-2.5 text-sm">
                      <div>
                        <span className="font-semibold text-green-800">{discount.code}</span>
                        <span className="text-green-700"> applied — −${Number(discount.discount_amount || (subtotal - preTaxTotal)).toFixed(2)}</span>
                        {discount.description && <span className="text-green-600 text-xs"> · {discount.description}</span>}
                      </div>
                      <button onClick={removeDiscount} className="text-green-600 hover:text-green-900 text-xs ml-2">✕</button>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-2">{i18n('registration.discountCode')}</label>
                      <div className="flex gap-2">
                        <input type="text" value={discountCodeInput}
                          onChange={e => setDiscountCodeInput(e.target.value.toUpperCase())}
                          onKeyDown={e => e.key === 'Enter' && applyDiscount()}
                          placeholder="Enter code" className="input flex-1 text-sm font-mono" />
                        <button onClick={applyDiscount} disabled={applyingDiscount || !discountCodeInput.trim()}
                          className="btn-outline text-sm px-3 disabled:opacity-50">
                          {applyingDiscount ? '…' : i18n('registration.apply')}
                        </button>
                      </div>
                      {discountError && <p className="mt-1 text-xs text-red-600">{discountError}</p>}
                    </div>
                  )}
                </div>

                {/* Total */}
                <div className="border-t border-gray-100 pt-4 space-y-1.5">
                  {(discount || taxEnabled) && (
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>Subtotal</span>
                      <span className={discount ? 'line-through' : ''}>${subtotal.toFixed(2)}</span>
                    </div>
                  )}
                  {discount && (
                    <div className="flex justify-between text-sm text-green-700 font-medium">
                      <span>Discount ({discount.code})</span>
                      <span>−${Number(subtotal - Number(discount.final_total)).toFixed(2)}</span>
                    </div>
                  )}
                  {addons?.some(a => selectedAddons?.[a.id]) && (
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>Add-ons</span>
                      <span>+${addons.filter(a => selectedAddons[a.id]).reduce((s, a) => s + Number(a.price), 0).toFixed(2)}</span>
                    </div>
                  )}
                  {taxEnabled && preTaxTotal > 0 && (
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>{event.tax_label || 'Tax'} ({event.tax_rate}%)</span>
                      <span>${taxAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-gray-900">
                    <span>Total · {totalQty} ticket{totalQty !== 1 ? 's' : ''}</span>
                    <span>{displayTotal === 0 ? 'Free' : `$${displayTotal.toFixed(2)}`}</span>
                  </div>
                </div>
              </>
            )}

            {/* Register button */}
            <button
              onClick={handleRegister}
              disabled={registering || totalQty === 0}
              className={`w-full py-3.5 px-4 rounded-xl font-semibold text-sm transition-all ${
                totalQty > 0 && !registering
                  ? 'bg-primary text-white hover:bg-primary/90 shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
            >
              {registerLabel}
            </button>

            {!user && totalQty > 0 && (
              <p className="text-xs text-gray-500 text-center">
                You&apos;ll be asked to sign in before completing registration
              </p>
            )}

            {/* Group registration link */}
            <div className="text-center">
              <Link
                href={`/events/${event.id}/group-register`}
                className="text-xs text-primary hover:underline font-medium"
              >
                Registering a group? Use group registration →
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
