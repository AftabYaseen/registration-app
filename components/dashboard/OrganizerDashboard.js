import { useState, useEffect } from 'react'
import Link from 'next/link'
import DashboardLayout from './DashboardLayout'
import StatsCard from './StatsCard'
import { createClient } from '@/lib/supabase/client'
import { EventIcon, CalendarIcon, UsersIcon, MoneyIcon, EmptyStateIcon, PlusIcon, WaveIcon, EditIcon, EyeIcon } from '@/components/ui/Icons'

export default function OrganizerDashboard({ user, profile }) {
  const [stats, setStats] = useState({
    totalEvents: 0,
    activeEvents: 0,
    totalRegistrations: 0,
    totalRevenue: 0
  })
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)

  const navigation = [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'My Events', href: '/organizer/events' },
    { label: 'Create Event', href: '/events/create' },
    { label: 'Reports', href: '/organizer/reports' },
    { label: 'Billing', href: '/organizer/billing' },
    { label: 'Payments', href: '/organizer/payments' },
    { label: 'Check-in', href: '/checkin' },
  ]

  useEffect(() => {
    loadData()
  }, [user.id])

  const loadData = async () => {
    const supabase = createClient()
    
    try {
      // Get organizer's events
      const { data: eventsData } = await supabase
        .from('events')
        .select(`
          *,
          registrations:registrations(count),
          ticket_types:ticket_types(*)
        `)
        .eq('created_by', user.id)
        .order('created_at', { ascending: false })

      setEvents(eventsData || [])

      const eventIds = (eventsData || []).map(e => e.id)

      // Fetch paid revenue across all organizer events
      let totalRevenue = 0
      if (eventIds.length > 0) {
        const { data: revenueRows } = await supabase
          .from('registrations')
          .select('total_amount')
          .in('event_id', eventIds)
          .eq('payment_status', 'paid')
          .neq('status', 'cancelled')
        totalRevenue = (revenueRows || []).reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0)
      }

      // Calculate stats
      const activeEvents = eventsData?.filter(e =>
        e.status === 'published' || e.status === 'registration_open'
      ).length || 0

      const totalRegistrations = eventsData?.reduce(
        (sum, e) => sum + (e.registrations?.[0]?.count || 0), 0
      ) || 0

      setStats({
        totalEvents: eventsData?.length || 0,
        activeEvents,
        totalRegistrations,
        totalRevenue,
      })
    } catch (error) {
      console.error('Error loading organizer data:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <DashboardLayout user={user} profile={profile} navigation={navigation}>
      <div className="space-y-8">
        {/* Welcome Section */}
        <div className="bg-gradient-to-r from-primary-500 to-primary-600 rounded-xl shadow-lg p-6 border border-primary-400 overflow-hidden relative">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -mr-32 -mt-32"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white opacity-5 rounded-full -ml-24 -mb-24"></div>
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-white/20 rounded-full">
                <WaveIcon className="w-8 h-8 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">
                  Welcome back, {profile.first_name}!
                </h2>
                <p className="text-primary-100 mt-1">Manage your events and track registrations</p>
              </div>
            </div>
            <Link href="/events/create" className="inline-flex items-center gap-2 px-4 py-2 bg-white text-primary-600 rounded-lg hover:bg-primary-50 hover:shadow-lg transition-all duration-200 font-medium">
              <PlusIcon className="w-5 h-5" />
              Create Event
            </Link>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatsCard
            title="Total Events"
            value={stats.totalEvents}
            IconComponent={EventIcon}
            color="primary"
          />
          <StatsCard
            title="Active Events"
            value={stats.activeEvents}
            IconComponent={CalendarIcon}
            color="secondary"
          />
          <StatsCard
            title="Total Registrations"
            value={stats.totalRegistrations}
            IconComponent={UsersIcon}
            color="accent"
          />
          <StatsCard
            title="Total Revenue"
            value={`$${stats.totalRevenue}`}
            IconComponent={MoneyIcon}
            color="success"
          />
        </div>

        {/* Quick Actions */}
        <div className="bg-gradient-to-br from-white to-primary-50/30 rounded-xl shadow-md border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center shadow-md">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-gray-900">Quick Actions</h3>
          </div>
          <div className="p-5 grid grid-cols-2 md:grid-cols-3 gap-4">
            <Link href="/events/create" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-green-200 bg-white hover:border-green-400 hover:bg-green-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center mb-3 shadow-lg shadow-green-500/20 group-hover:shadow-green-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">Create Event</span>
              <span className="text-xs text-gray-400 mt-0.5">Add a new event</span>
            </Link>

            <Link href="/organizer/events" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-blue-200 bg-white hover:border-blue-400 hover:bg-blue-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center mb-3 shadow-lg shadow-blue-500/20 group-hover:shadow-blue-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">My Events</span>
              <span className="text-xs text-gray-400 mt-0.5">Manage & edit</span>
            </Link>

            <Link href="/organizer/reports" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-indigo-200 bg-white hover:border-indigo-400 hover:bg-indigo-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 flex items-center justify-center mb-3 shadow-lg shadow-indigo-500/20 group-hover:shadow-indigo-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">Reports</span>
              <span className="text-xs text-gray-400 mt-0.5">Stats & analytics</span>
            </Link>

            <Link href="/organizer/billing" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-violet-200 bg-white hover:border-violet-400 hover:bg-violet-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-violet-600 flex items-center justify-center mb-3 shadow-lg shadow-violet-500/20 group-hover:shadow-violet-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">Billing</span>
              <span className="text-xs text-gray-400 mt-0.5">Event slots & plan</span>
            </Link>

            <Link href="/checkin" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-amber-200 bg-white hover:border-amber-400 hover:bg-amber-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center mb-3 shadow-lg shadow-amber-500/20 group-hover:shadow-amber-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">Check-in</span>
              <span className="text-xs text-gray-400 mt-0.5">QR scan / code</span>
            </Link>

            <Link href="/registrations" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-purple-200 bg-white hover:border-purple-400 hover:bg-purple-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center mb-3 shadow-lg shadow-purple-500/20 group-hover:shadow-purple-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">My Tickets</span>
              <span className="text-xs text-gray-400 mt-0.5">Registrations</span>
            </Link>

            <Link href="/organizer/broadcast" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-teal-200 bg-white hover:border-teal-400 hover:bg-teal-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center mb-3 shadow-lg shadow-teal-500/20 group-hover:shadow-teal-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">Email Attendees</span>
              <span className="text-xs text-gray-400 mt-0.5">Broadcast message</span>
            </Link>

            <Link href="/organizer/payments" className="group flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-orange-200 bg-white hover:border-orange-400 hover:bg-orange-50 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 text-center">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center mb-3 shadow-lg shadow-orange-500/20 group-hover:shadow-orange-500/40 group-hover:scale-110 transition-all">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-800">Payments</span>
              <span className="text-xs text-gray-400 mt-0.5">Stripe / Authorize.net</span>
            </Link>
          </div>
        </div>

        {/* My Events */}
        <div className="bg-gradient-to-br from-white to-gray-50 rounded-xl shadow-md border border-gray-200 overflow-hidden">
          <div className="p-6 bg-gradient-to-r from-gray-50 to-white border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-primary-500 to-primary-600 rounded-lg">
                  <EventIcon className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900">My Events</h3>
              </div>
              <Link href="/organizer/events" className="text-sm text-primary-600 hover:text-primary-700 font-medium">
                View All →
              </Link>
            </div>
          </div>
          
          {loading ? (
            <div className="p-6">
              <div className="animate-pulse space-y-4">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-20 bg-gradient-to-r from-gray-200 to-gray-100 rounded-lg"></div>
                ))}
              </div>
            </div>
          ) : events.length > 0 ? (
            <div className="divide-y divide-gray-200">
              {events.slice(0, 5).map((event) => (
                <div key={event.id} className="p-6 hover:bg-gradient-to-r hover:from-primary-50 hover:to-white transition-all duration-200 group">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-gradient-to-br from-primary-100 to-primary-50 rounded-lg group-hover:from-primary-200 group-hover:to-primary-100 transition-colors">
                          <CalendarIcon className="w-5 h-5 text-primary-600" />
                        </div>
                        <div className="flex-1">
                          <h4 className="text-base font-semibold text-gray-900">{event.name || event.title}</h4>
                          <p className="text-sm text-gray-500">
                            {new Date(event.start_date).toLocaleDateString('en-US', { 
                              weekday: 'short', 
                              year: 'numeric', 
                              month: 'short', 
                              day: 'numeric' 
                            })}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-11">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          event.status === 'published' ? 'bg-green-100 text-green-800' :
                          event.status === 'draft' ? 'bg-gray-100 text-gray-800' :
                          'bg-yellow-100 text-yellow-800'
                        }`}>
                          {event.status}
                        </span>
                        {event.approval_status === 'rejected' && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                            Rejected
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-2">
                      <Link
                        href={`/events/${event.id}/edit`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-50 text-primary-700 rounded-lg hover:bg-primary-100 hover:shadow-md transition-all text-sm font-medium whitespace-nowrap"
                      >
                        <EditIcon className="w-4 h-4" />
                        Edit
                      </Link>
                      <Link
                        href={`/events/${event.id}/discounts`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100 hover:shadow-md transition-all text-sm font-medium whitespace-nowrap"
                      >
                        <span className="text-sm leading-none">%</span>
                        Discounts
                      </Link>
                      <Link
                        href={`/events/${event.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 hover:shadow-md transition-all text-sm font-medium whitespace-nowrap"
                      >
                        <EyeIcon className="w-4 h-4" />
                        View
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-gray-100 to-gray-50 flex items-center justify-center">
                <EmptyStateIcon className="w-8 h-8 text-gray-400" />
              </div>
              <h3 className="text-base font-semibold text-gray-900">No events yet</h3>
              <p className="mt-1 text-sm text-gray-500">Get started by creating your first event.</p>
              <div className="mt-6">
                <Link href="/events/create" className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 hover:shadow-lg transition-all duration-200 font-medium">
                  <PlusIcon className="w-5 h-5" />
                  Create Event
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}