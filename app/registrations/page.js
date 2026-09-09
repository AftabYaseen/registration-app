'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import Link from 'next/link'

export default function RegistrationsPage() {
  const [user, setUser] = useState(null)
  const [registrations, setRegistrations] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const router = useRouter()

  useEffect(() => {
    loadRegistrations()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadRegistrations = async () => {
    try {
      const currentUser = await getCurrentUser()
      if (!currentUser) {
        router.push('/login')
        return
      }

      setUser(currentUser)
      const supabase = createClient()

      const { data, error } = await supabase
        .from('registrations')
        .select(`
          *,
          event:events (
            id,
            title,
            description,
            start_date,
            end_date,
            venue_name,
            venue_address,
            is_virtual,
            status
          ),
          ticket_type:ticket_types (
            id,
            name,
            description,
            price
          )
        `)
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false })

      if (error) throw error
      setRegistrations(data || [])
    } catch (err) {
      console.error('Error loading registrations:', err)
    } finally {
      setLoading(false)
    }
  }

  const getFilteredRegistrations = () => {
    const now = new Date()
    return registrations.filter(reg => {
      if (!reg.event) return false
      if (filter === 'cancelled') return reg.status === 'cancelled'
      if (filter === 'upcoming') return new Date(reg.event.start_date) > now && reg.status !== 'cancelled'
      if (filter === 'past') return new Date(reg.event.end_date) < now && reg.status !== 'cancelled'
      return true
    })
  }

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }

  const formatTime = (dateString) => {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const isUpcoming = (event) => new Date(event.start_date) > new Date()

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  const filteredRegistrations = getFilteredRegistrations()
  const counts = {
    all: registrations.length,
    upcoming: registrations.filter(r => r.event && new Date(r.event.start_date) > new Date() && r.status !== 'cancelled').length,
    past: registrations.filter(r => r.event && new Date(r.event.end_date) < new Date() && r.status !== 'cancelled').length,
    cancelled: registrations.filter(r => r.status === 'cancelled').length
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between py-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push('/dashboard')}
                className="p-2 -ml-2 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                title="Back to Dashboard"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">My Registrations</h1>
                <p className="text-sm text-gray-500">{registrations.length} total</p>
              </div>
            </div>
            <Link
              href="/browse"
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-600 text-sm font-semibold transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              Browse Events
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Filter tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[
            { key: 'all', label: 'All' },
            { key: 'upcoming', label: 'Upcoming' },
            { key: 'past', label: 'Past' },
            { key: 'cancelled', label: 'Cancelled' }
          ].map(opt => (
            <button
              key={opt.key}
              onClick={() => setFilter(opt.key)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                filter === opt.key
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              {opt.label}
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                filter === opt.key
                  ? 'bg-white/20 text-white'
                  : 'bg-gray-100 text-gray-500'
              }`}>
                {counts[opt.key]}
              </span>
            </button>
          ))}
        </div>

        {/* Registration cards */}
        {filteredRegistrations.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              {filter === 'all' ? 'No registrations yet' : `No ${filter} registrations`}
            </h3>
            <p className="text-sm text-gray-500 mb-6 max-w-sm mx-auto">
              {filter === 'all'
                ? 'Browse events and register to see your tickets here.'
                : `You don't have any ${filter} registrations right now.`
              }
            </p>
            {filter === 'all' && (
              <Link
                href="/browse"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-600 text-sm font-semibold transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Browse Events
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRegistrations.map((reg) => {
              const upcoming = isUpcoming(reg.event)
              const isCancelled = reg.status === 'cancelled'

              return (
                <div
                  key={reg.id}
                  className={`bg-white rounded-2xl shadow-sm border overflow-hidden transition-all hover:shadow-md ${
                    isCancelled ? 'border-red-100 opacity-75' : 'border-gray-100'
                  }`}
                >
                  <div className="flex">
                    {/* Date sidebar */}
                    <div className={`w-20 sm:w-24 flex-shrink-0 flex flex-col items-center justify-center py-5 ${
                      isCancelled ? 'bg-red-50' : upcoming ? 'bg-primary/5' : 'bg-gray-50'
                    }`}>
                      <span className={`text-xs font-bold uppercase tracking-wider ${
                        isCancelled ? 'text-red-400' : upcoming ? 'text-primary' : 'text-gray-400'
                      }`}>
                        {new Date(reg.event.start_date).toLocaleDateString('en-US', { month: 'short' })}
                      </span>
                      <span className={`text-2xl font-bold ${
                        isCancelled ? 'text-red-300' : upcoming ? 'text-gray-900' : 'text-gray-400'
                      }`}>
                        {new Date(reg.event.start_date).getDate()}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(reg.event.start_date).getFullYear()}
                      </span>
                    </div>

                    {/* Content */}
                    <div className="flex-1 p-4 sm:p-5">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <h3 className="text-base font-semibold text-gray-900 truncate">
                              {reg.event.title}
                            </h3>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                              reg.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                              reg.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                              reg.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                              reg.checked_in_at ? 'bg-blue-100 text-blue-700' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              {reg.checked_in_at ? 'Checked In' : reg.status}
                            </span>
                          </div>

                          {/* Event details row */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500 mb-2">
                            <span className="flex items-center gap-1">
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              {formatTime(reg.event.start_date)}
                            </span>
                            {reg.event.venue_name && (
                              <span className="flex items-center gap-1">
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                                {reg.event.venue_name}
                              </span>
                            )}
                            {reg.event.is_virtual && (
                              <span className="flex items-center gap-1 text-blue-600">
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                                Virtual
                              </span>
                            )}
                          </div>

                          {/* Ticket info */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                            {reg.ticket_type && (
                              <span className="text-gray-600">
                                <span className="font-medium">{reg.ticket_type.name}</span>
                                {reg.quantity > 1 && ` x ${reg.quantity}`}
                              </span>
                            )}
                            <span className="font-semibold text-gray-900">
                              {Number(reg.total_amount) > 0
                                ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(reg.total_amount)
                                : 'Free'
                              }
                            </span>
                            {reg.confirmation_code && (
                              <span className="font-mono text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded">
                                {reg.confirmation_code}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex sm:flex-col gap-2 flex-shrink-0">
                          <Link
                            href={`/e/${reg.event.id}`}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 text-sm font-medium transition-colors"
                          >
                            View Event
                          </Link>
                          {reg.confirmation_code && reg.status === 'confirmed' && (
                            <Link
                              href={`/registrations/${reg.id}/confirmation`}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 text-sm font-medium transition-colors"
                            >
                              My Ticket
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
