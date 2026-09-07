'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function OrganizerReportsPage() {
  const router = useRouter()
  const [stats, setStats] = useState(null)
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    loadReports()
  }, [])

  const loadReports = async () => {
    try {
      const res = await fetch('/api/organizer/reports', { credentials: 'include' })
      if (res.status === 401) { router.push('/login'); return }
      if (res.status === 403) { router.push('/dashboard'); return }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to load reports')
      }
      const data = await res.json()
      setStats(data.stats)
      setEvents(data.events || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const fmtDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const fmtMoney = (v) => `$${Number(v || 0).toFixed(2)}`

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
            <div>
              <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
                <Link href="/dashboard" className="hover:text-primary">Dashboard</Link>
                <span>/</span>
                <span className="text-gray-700">Reports</span>
              </div>
              <h1 className="text-xl font-bold text-gray-900">My Reports & Analytics</h1>
            </div>
            <button onClick={() => router.push('/dashboard')} className="text-sm text-gray-500 hover:text-gray-700">
              &larr; Back to Dashboard
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
        )}

        {/* Stat cards */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard label="Total Events" value={stats.totalEvents} color="blue" icon={
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            } />
            <StatCard label="Active Events" value={stats.activeEvents} color="green" icon={
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            } />
            <StatCard label="Registrations" value={stats.totalRegistrations} color="purple" icon={
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
            } />
            <StatCard label="Checked In" value={stats.checkedInCount} color="amber" icon={
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            } />
            <StatCard label="Total Revenue" value={fmtMoney(stats.totalRevenue)} color="emerald" icon={
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            } />
          </div>
        )}

        {/* Per-event breakdown */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="font-bold text-gray-900">Event Breakdown</h2>
            <span className="text-sm text-gray-500">{events.length} event{events.length !== 1 ? 's' : ''}</span>
          </div>

          {events.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-gray-500">No events yet. Create your first event to see stats here.</p>
              <Link href="/events/create" className="inline-block mt-4 text-sm text-primary font-semibold hover:underline">Create Event &rarr;</Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Event</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Date</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-600">Status</th>
                    <th className="text-right px-5 py-3 font-semibold text-gray-600">Registrations</th>
                    <th className="text-right px-5 py-3 font-semibold text-gray-600">Checked In</th>
                    <th className="text-right px-5 py-3 font-semibold text-gray-600">Revenue</th>
                    <th className="text-right px-5 py-3 font-semibold text-gray-600"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {events.map(ev => (
                    <tr key={ev.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-5 py-3.5 font-medium text-gray-900 max-w-[250px] truncate">{ev.title}</td>
                      <td className="px-5 py-3.5 text-gray-500">{fmtDate(ev.start_date)}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          ev.status === 'published' || ev.status === 'registration_open' ? 'bg-green-50 text-green-700 border border-green-200' :
                          ev.status === 'draft' ? 'bg-gray-100 text-gray-600 border border-gray-200' :
                          'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {ev.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-gray-900">{ev.registrations}</td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="text-gray-900 font-semibold">{ev.checked_in}</span>
                        {ev.registrations > 0 && (
                          <span className="text-gray-400 text-xs ml-1">({Math.round(ev.checked_in / ev.registrations * 100)}%)</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-green-700">{fmtMoney(ev.revenue)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-3">
                          <Link href={`/events/${ev.id}/attendees`} className="text-xs text-primary font-semibold hover:underline">
                            View
                          </Link>
                          <a
                            href={`/api/organizer/events/${ev.id}/attendees/export`}
                            download
                            className="text-xs text-gray-500 font-semibold hover:text-gray-800"
                          >
                            Export CSV
                          </a>
                          <Link
                            href={`/organizer/events/${ev.id}/duties`}
                            className="text-xs text-gray-500 font-semibold hover:text-gray-800"
                          >
                            Staff Duties
                          </Link>
                          <Link
                            href={`/organizer/events/${ev.id}/schedule`}
                            className="text-xs text-gray-500 font-semibold hover:text-gray-800"
                          >
                            Schedule
                          </Link>
                          <Link
                            href={`/organizer/events/${ev.id}/form-builder`}
                            className="text-xs text-gray-500 font-semibold hover:text-gray-800"
                          >
                            Form Builder
                          </Link>
                          <Link
                            href={`/organizer/events/${ev.id}/resources`}
                            className="text-xs text-gray-500 font-semibold hover:text-gray-800"
                          >
                            Resources
                          </Link>
                          <Link
                            href={`/organizer/events/${ev.id}/shifts`}
                            className="text-xs text-gray-500 font-semibold hover:text-gray-800"
                          >
                            Open Shifts
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({ label, value, color, icon }) {
  const colors = {
    blue:    'from-blue-500 to-blue-600 shadow-blue-500/20',
    green:   'from-green-500 to-green-600 shadow-green-500/20',
    purple:  'from-purple-500 to-purple-600 shadow-purple-500/20',
    amber:   'from-amber-500 to-amber-600 shadow-amber-500/20',
    emerald: 'from-emerald-500 to-emerald-600 shadow-emerald-500/20'
  }
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colors[color]} flex items-center justify-center text-white shadow-lg flex-shrink-0`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-xs text-gray-500 font-medium">{label}</p>
      </div>
    </div>
  )
}
