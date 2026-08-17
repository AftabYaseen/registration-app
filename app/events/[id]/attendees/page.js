'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function EventAttendeesPage() {
  const { id } = useParams()
  const router = useRouter()
  const [event, setEvent] = useState(null)
  const [registrations, setRegistrations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    loadData()
  }, [id])

  const loadData = async () => {
    try {
      const res = await fetch(`/api/events/${id}/attendees`, { credentials: 'include' })
      if (res.status === 401) { router.push('/login'); return }
      if (res.status === 403) { router.push('/dashboard'); return }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to load attendees')
      }
      const data = await res.json()
      setEvent(data.event || null)
      setRegistrations(data.registrations || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const filtered = registrations.filter(r => {
    const name = `${r.first_name || ''} ${r.last_name || ''} ${r.email || ''}`.toLowerCase()
    if (search && !name.includes(search.toLowerCase())) return false
    if (statusFilter === 'checked_in' && !r.checked_in) return false
    if (statusFilter === 'not_checked_in' && r.checked_in) return false
    if (statusFilter === 'confirmed' && r.status !== 'confirmed') return false
    if (statusFilter === 'pending' && r.status !== 'pending') return false
    return true
  })

  const checkedInCount = registrations.filter(r => r.checked_in).length
  const confirmedCount = registrations.filter(r => r.status === 'confirmed').length

  const fmtDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
                <Link href="/dashboard" className="hover:text-primary">Dashboard</Link>
                <span>/</span>
                <Link href="/organizer/events" className="hover:text-primary">My Events</Link>
                <span>/</span>
                <span className="text-gray-700 truncate">{event?.title || 'Event'}</span>
              </div>
              <h1 className="text-xl font-bold text-gray-900">Attendees & Registrations</h1>
            </div>
            <div className="flex items-center gap-2">
              <Link href={`/events/${id}/edit`} className="text-sm text-gray-600 hover:text-primary font-medium">Edit Event</Link>
              <Link href={`/events/${id}/discounts`} className="text-sm text-gray-600 hover:text-primary font-medium">Discounts</Link>
              <button onClick={() => router.back()} className="text-sm text-gray-500 hover:text-gray-700 ml-2">
                &larr; Back
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
        )}

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-gray-200 p-4 text-center">
            <p className="text-2xl font-bold text-gray-900">{registrations.length}</p>
            <p className="text-xs text-gray-500 font-medium mt-1">Total Registrations</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-4 text-center">
            <p className="text-2xl font-bold text-green-600">{confirmedCount}</p>
            <p className="text-xs text-gray-500 font-medium mt-1">Confirmed</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-4 text-center">
            <p className="text-2xl font-bold text-blue-600">{checkedInCount}</p>
            <p className="text-xs text-gray-500 font-medium mt-1">Checked In</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-4 text-center">
            <p className="text-2xl font-bold text-amber-600">{registrations.length - checkedInCount}</p>
            <p className="text-xs text-gray-500 font-medium mt-1">Not Yet Arrived</p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="border border-gray-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
          >
            <option value="all">All statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="pending">Pending</option>
            <option value="checked_in">Checked in</option>
            <option value="not_checked_in">Not checked in</option>
          </select>
          <span className="text-sm text-gray-500 whitespace-nowrap">{filtered.length} of {registrations.length}</span>
        </div>

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gray-100 flex items-center justify-center mb-3">
              <svg className="w-7 h-7 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
            </div>
            <h3 className="font-semibold text-gray-800">No registrations found</h3>
            <p className="text-sm text-gray-500 mt-1">
              {search || statusFilter !== 'all' ? 'Try adjusting your filters.' : 'No one has registered for this event yet.'}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Attendee</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Ticket</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Status</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Check-in</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Code</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(r => (
                    <tr key={r.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-5 py-3.5">
                        <div>
                          <p className="font-medium text-gray-900">{r.first_name} {r.last_name}</p>
                          <p className="text-xs text-gray-400">{r.email}</p>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                          {r.ticket_type_name || 'General'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          r.status === 'confirmed' ? 'bg-green-50 text-green-700 border border-green-200' :
                          r.status === 'cancelled' ? 'bg-red-50 text-red-700 border border-red-200' :
                          'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        {r.checked_in ? (
                          <div>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                              Checked in
                            </span>
                            {r.checked_in_at && <p className="text-[11px] text-gray-400 mt-0.5">{fmtDate(r.checked_in_at)}</p>}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Not yet</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <code className="text-xs font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded">{r.confirmation_code || '-'}</code>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-gray-500">{fmtDate(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
