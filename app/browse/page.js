'use client'

/**
 * /browse  —  Public events listing page
 *
 * Anyone can reach this page without logging in. Cards link to /e/[id]
 * (the public single-event landing page). Linked from the homepage header.
 */

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { useSiteLogo } from '@/lib/hooks/useLogo'
import { getCurrentUser } from '@/lib/auth'
import { Suspense } from 'react'

// ─── helpers ─────────────────────────────────────────────────────────────────

function fmtDate(d) {
  return new Date(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
function fmtTime(d) {
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}
function priceLabel(min, max) {
  if (min === null) return null
  if (min === 0 && max === 0) return 'Free'
  if (min === 0) return `Free – $${Number(max).toFixed(2)}`
  if (min === max) return `$${Number(min).toFixed(2)}`
  return `$${Number(min).toFixed(2)} – $${Number(max).toFixed(2)}`
}

// ─── EventCard ────────────────────────────────────────────────────────────────

function EventCard({ event }) {
  const img = event.banner_image_url || event.featured_image_url
  const price = priceLabel(event.minPrice, event.maxPrice)
  const location = event.is_virtual
    ? event.virtual_platform || 'Online Event'
    : [event.venue_name, event.venue_city].filter(Boolean).join(' · ') || 'TBA'

  return (
    <Link href={`/e/${event.id}`} className="group flex flex-col rounded-2xl border border-gray-200 overflow-hidden hover:shadow-lg hover:border-gray-300 transition-all duration-200 bg-white">
      {/* Thumbnail */}
      <div className="relative h-44 bg-gradient-to-br from-primary/80 to-secondary/80 overflow-hidden">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt={event.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <div className="w-full h-full flex items-center justify-center opacity-30">
            <svg className="w-16 h-16 text-white" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
            </svg>
          </div>
        )}

        {/* Type badge */}
        <div className="absolute top-3 left-3">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold backdrop-blur-sm ${event.is_virtual ? 'bg-blue-600/80 text-white' : 'bg-green-600/80 text-white'}`}>
            {event.is_virtual
              ? <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>Online</>
              : <><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>In-Person</>
            }
          </span>
        </div>

        {/* Price badge */}
        {price && (
          <div className="absolute top-3 right-3">
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-white/90 text-gray-900 shadow-sm">{price}</span>
          </div>
        )}
      </div>

      {/* Card body */}
      <div className="flex flex-col flex-1 p-4">
        {/* Date */}
        <p className="text-xs font-semibold text-primary uppercase tracking-wide mb-1">
          {fmtDate(event.start_date)} · {fmtTime(event.start_date)}
        </p>

        {/* Title */}
        <h3 className="font-bold text-gray-900 text-sm leading-snug mb-1 line-clamp-2 group-hover:text-primary transition-colors">
          {event.title}
        </h3>

        {/* Short description */}
        {event.short_description && (
          <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed mb-3 flex-1">
            {event.short_description}
          </p>
        )}

        {/* Location row */}
        <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-auto pt-2 border-t border-gray-100">
          {event.is_virtual
            ? <svg className="w-3.5 h-3.5 flex-shrink-0 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
            : <svg className="w-3.5 h-3.5 flex-shrink-0 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
          }
          <span className="truncate">{location}</span>
        </div>
      </div>
    </Link>
  )
}

// ─── Skeleton card ────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-gray-200 overflow-hidden bg-white animate-pulse">
      <div className="h-44 bg-gray-200" />
      <div className="p-4 space-y-2">
        <div className="h-3 w-24 bg-gray-200 rounded" />
        <div className="h-4 w-3/4 bg-gray-200 rounded" />
        <div className="h-3 w-full bg-gray-100 rounded" />
        <div className="h-3 w-2/3 bg-gray-100 rounded" />
      </div>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

function BrowseContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const { logo: siteLogo } = useSiteLogo()
  const [user, setUser] = useState(null)

  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)

  // Filters
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [type, setType] = useState(searchParams.get('type') || '')
  const [showPast, setShowPast] = useState(false)

  // Check auth (optional — page is public)
  useEffect(() => {
    getCurrentUser().then(setUser).catch(() => {})
  }, [])

  const fetchEvents = useCallback(async (opts = {}) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        search:   opts.search   ?? search,
        type:     opts.type     ?? type,
        upcoming: (opts.showPast ?? showPast) ? 'false' : 'true'
      })
      const res = await fetch(`/api/events/public?${params}`)
      const body = await res.json()
      setEvents(body.events || [])
      setTotal(body.events?.length || 0)
    } catch {
      setEvents([])
    } finally {
      setLoading(false)
    }
  }, [search, type, showPast])

  useEffect(() => { fetchEvents() }, []) // initial load

  const applyFilters = (patch = {}) => {
    const next = { search, type, showPast, ...patch }
    const qs = new URLSearchParams()
    if (next.search) qs.set('search', next.search)
    if (next.type)   qs.set('type', next.type)
    router.replace(`/browse${qs.toString() ? '?' + qs.toString() : ''}`, { scroll: false })
    fetchEvents(next)
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    applyFilters()
  }

  const clearFilters = () => {
    setSearch(''); setType(''); setShowPast(false)
    router.replace('/browse', { scroll: false })
    fetchEvents({ search: '', type: '', showPast: false })
  }

  const hasFilters = search || type || showPast

  return (
    <div className="min-h-screen bg-gray-50">

      {/* ── Nav ── */}
      <nav className="bg-white/95 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <Link href="/" className="flex items-center gap-3">
              {siteLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={siteLogo} alt="At The Roc" className="h-10 w-10 object-contain rounded-lg" />
              ) : (
                <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                  <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" /></svg>
                </div>
              )}
              <span className="text-xl font-bold text-gray-900">At The Roc</span>
            </Link>
            <div className="hidden md:flex items-center gap-7">
              {[
                { href: '/browse',   label: 'Browse Events' },
                { href: '/how-to',   label: 'How It Works' },
                { href: '/#pricing', label: 'Pricing' },
                { href: '/contact',  label: 'Contact' },
              ].map(({ href, label }) => (
                <Link key={href} href={href} className="text-sm font-medium text-gray-600 hover:text-primary transition-colors">{label}</Link>
              ))}
            </div>
            <div className="flex items-center gap-3">
              {user ? (
                <Link href="/dashboard" className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">Dashboard</Link>
              ) : (
                <>
                  <Link href="/login" className="hidden sm:inline-block text-sm font-medium text-gray-700 hover:text-primary transition-colors">Sign In</Link>
                  <Link href="/register" className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">Sign Up Free</Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* ── Hero banner ── */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 mb-2">Browse Events</h1>
          <p className="text-base text-gray-500 mb-8">Discover upcoming events near you or online.</p>

          {/* Search bar */}
          <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-2xl">
            <div className="relative flex-1">
              <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search events by name or description…"
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </div>
            <button type="submit" className="btn-primary px-5 text-sm rounded-xl">Search</button>
          </form>
        </div>
      </div>

      {/* ── Filters + results ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">

        {/* Filter row */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          {/* Type */}
          <select
            value={type}
            onChange={e => { setType(e.target.value); applyFilters({ type: e.target.value }) }}
            className="text-sm border border-gray-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors cursor-pointer"
          >
            <option value="">All types</option>
            <option value="in-person">In-Person</option>
            <option value="virtual">Online</option>
          </select>

          {/* Past events toggle */}
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPast}
              onChange={e => { setShowPast(e.target.checked); applyFilters({ showPast: e.target.checked }) }}
              className="w-4 h-4 accent-primary rounded"
            />
            Include past events
          </label>

          {/* Clear filters */}
          {hasFilters && (
            <button onClick={clearFilters} className="text-sm text-gray-500 hover:text-red-600 transition-colors underline-offset-2 hover:underline ml-auto">
              Clear filters
            </button>
          )}
        </div>

        {/* Result count */}
        {!loading && (
          <p className="text-sm text-gray-500 mb-5">
            {total === 0 ? 'No events found' : `${total} event${total !== 1 ? 's' : ''} found`}
            {hasFilters && ' · '}
            {hasFilters && (
              <button onClick={clearFilters} className="text-primary hover:underline">show all</button>
            )}
          </p>
        )}

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            </div>
            <h3 className="text-lg font-semibold text-gray-800 mb-1">No events found</h3>
            <p className="text-sm text-gray-500 max-w-xs mb-6">
              {hasFilters ? 'Try adjusting your filters or search terms.' : 'No upcoming events have been published yet. Check back soon!'}
            </p>
            {hasFilters && (
              <button onClick={clearFilters} className="btn-primary text-sm px-5">Clear filters</button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {events.map(ev => <EventCard key={ev.id} event={ev} />)}
          </div>
        )}
      </div>

      {/* ── Footer ── */}
      <footer className="border-t border-gray-200 bg-white mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-gray-500">
          <p>© {new Date().getFullYear()} At The Roc. All rights reserved.</p>
          <p className="italic text-gray-400">Meet at the rock.</p>
          <div className="flex gap-5">
            <Link href="/how-to"  className="hover:text-gray-900 transition-colors">How It Works</Link>
            <Link href="/contact" className="hover:text-gray-900 transition-colors">Contact</Link>
            <Link href="/privacy" className="hover:text-gray-900 transition-colors">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default function BrowsePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    }>
      <BrowseContent />
    </Suspense>
  )
}
