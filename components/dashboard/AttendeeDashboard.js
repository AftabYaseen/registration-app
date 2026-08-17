import { useState, useEffect } from 'react'
import DashboardLayout from './DashboardLayout'
import StatsCard from './StatsCard'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { TicketIcon, CalendarIcon, CheckCircleIcon, SearchIcon, UserIcon, EmptyStateIcon, LocationIcon, EventIcon } from '@/components/ui/Icons'

export default function AttendeeDashboard({ user, profile }) {
  const [stats, setStats] = useState({
    registrations: 0,
    upcomingEvents: 0,
    completedEvents: 0
  })
  const [registrations, setRegistrations] = useState([])
  const [upcomingEvents, setUpcomingEvents] = useState([])
  const [loading, setLoading] = useState(true)

  const navigation = [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Browse Events', href: '/browse' },
    { label: 'My Registrations', href: '/registrations' },
    ...(profile?.role === 'speaker' ? [{ label: 'Speaker Portal', href: '/speaker' }] : []),
    ...(profile?.role === 'staff' ? [
      { label: 'Staff Portal', href: '/staff' },
      { label: 'Check-in', href: '/checkin' }
    ] : [])
  ]

  useEffect(() => {
    async function loadData() {
      const supabase = createClient()

      try {
        // Get user registrations
        const { data: userRegistrations } = await supabase
          .from('registrations')
          .select(`
            *,
            event:events(*),
            ticket_type:ticket_types(*)
          `)
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })

        setRegistrations(userRegistrations || [])

        // Get upcoming available events (approved and published)
        const now = new Date().toISOString()
        const { data: availableEvents } = await supabase
          .from('events')
          .select('*')
          .eq('approval_status', 'approved')
          .eq('status', 'published')
          .gte('start_date', now)
          .order('start_date', { ascending: true })
          .limit(5)

        setUpcomingEvents(availableEvents || [])

        // Calculate stats
        const upcoming = userRegistrations?.filter(reg =>
          reg.event && new Date(reg.event.start_date) > new Date()
        ).length || 0

        const completed = userRegistrations?.filter(reg =>
          reg.event && new Date(reg.event.end_date) < new Date()
        ).length || 0

        setStats({
          registrations: userRegistrations?.length || 0,
          upcomingEvents: upcoming,
          completedEvents: completed
        })
      } catch (error) {
        console.error('Error loading attendee data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [user.id])

  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }

  const formatTime = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <DashboardLayout user={user} profile={profile} navigation={navigation}>
      <div className="space-y-8">
        {/* Welcome section */}
        <div className="bg-gradient-to-r from-primary-500 via-primary-600 to-primary-700 rounded-2xl shadow-lg p-6 sm:p-8 overflow-hidden relative">
          <div className="absolute top-0 right-0 w-72 h-72 bg-white opacity-5 rounded-full -mr-20 -mt-20"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white opacity-5 rounded-full -ml-12 -mb-12"></div>
          <div className="relative z-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
              Welcome back, {profile.first_name}!
            </h2>
            <p className="text-primary-100 text-base">
              Discover events, manage your registrations, and stay up to date.
            </p>
          </div>
        </div>

        {/* Stats cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
          <StatsCard
            title="My Tickets"
            value={stats.registrations}
            IconComponent={TicketIcon}
            color="primary"
          />
          <StatsCard
            title="Upcoming"
            value={stats.upcomingEvents}
            IconComponent={CalendarIcon}
            color="secondary"
          />
          <StatsCard
            title="Attended"
            value={stats.completedEvents}
            IconComponent={CheckCircleIcon}
            color="success"
          />
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Link
            href="/browse"
            className="group bg-white rounded-xl border-2 border-green-100 p-5 text-center hover:border-green-300 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          >
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center shadow-lg shadow-green-500/25 group-hover:shadow-green-500/40 group-hover:scale-110 transition-all">
              <SearchIcon className="w-6 h-6 text-white" />
            </div>
            <p className="text-sm font-semibold text-gray-900">Browse Events</p>
            <p className="text-xs text-gray-500 mt-1">Discover new events</p>
          </Link>
          <Link
            href="/registrations"
            className="group bg-white rounded-xl border-2 border-blue-100 p-5 text-center hover:border-blue-300 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          >
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/25 group-hover:shadow-blue-500/40 group-hover:scale-110 transition-all">
              <TicketIcon className="w-6 h-6 text-white" />
            </div>
            <p className="text-sm font-semibold text-gray-900">My Tickets</p>
            <p className="text-xs text-gray-500 mt-1">View registrations</p>
          </Link>
          <Link
            href="/profile"
            className="group bg-white rounded-xl border-2 border-purple-100 p-5 text-center hover:border-purple-300 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          >
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center shadow-lg shadow-purple-500/25 group-hover:shadow-purple-500/40 group-hover:scale-110 transition-all">
              <UserIcon className="w-6 h-6 text-white" />
            </div>
            <p className="text-sm font-semibold text-gray-900">My Profile</p>
            <p className="text-xs text-gray-500 mt-1">Update your info</p>
          </Link>
          <Link
            href="/settings"
            className="group bg-white rounded-xl border-2 border-amber-100 p-5 text-center hover:border-amber-300 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
          >
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/25 group-hover:shadow-amber-500/40 group-hover:scale-110 transition-all">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-gray-900">Settings</p>
            <p className="text-xs text-gray-500 mt-1">Account settings</p>
          </Link>
        </div>

        {/* Two-column layout for events and registrations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Upcoming Events */}
          <div className="bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-green-500 to-green-600 rounded-lg">
                  <EventIcon className="w-4 h-4 text-white" />
                </div>
                <h3 className="text-base font-semibold text-gray-900">Upcoming Events</h3>
              </div>
              <Link href="/browse" className="text-sm text-primary font-medium hover:text-primary-600">
                View all
              </Link>
            </div>

            {loading ? (
              <div className="p-6">
                <div className="animate-pulse space-y-4">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-16 bg-gray-100 rounded-lg"></div>
                  ))}
                </div>
              </div>
            ) : upcomingEvents.length > 0 ? (
              <div className="divide-y divide-gray-50">
                {upcomingEvents.map((event) => (
                  <Link
                    key={event.id}
                    href={`/e/${event.id}`}
                    className="block px-6 py-4 hover:bg-gray-50 transition-colors group"
                  >
                    <div className="flex items-start gap-4">
                      {/* Date badge */}
                      <div className="flex-shrink-0 w-12 text-center">
                        <p className="text-xs font-semibold text-primary uppercase">
                          {new Date(event.start_date).toLocaleDateString('en-US', { month: 'short' })}
                        </p>
                        <p className="text-xl font-bold text-gray-900 leading-tight">
                          {new Date(event.start_date).getDate()}
                        </p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-semibold text-gray-900 group-hover:text-primary transition-colors truncate">
                          {event.title || event.name}
                        </h4>
                        <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                          <span className="flex items-center gap-1">
                            <CalendarIcon className="w-3.5 h-3.5" />
                            {formatTime(event.start_date)}
                          </span>
                          <span className="flex items-center gap-1 truncate">
                            <LocationIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            {event.is_virtual ? 'Online' : (event.venue_name || event.city || 'TBA')}
                          </span>
                        </div>
                      </div>
                      <svg className="w-4 h-4 text-gray-300 group-hover:text-primary flex-shrink-0 mt-1 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="p-10 text-center">
                <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-gray-100 flex items-center justify-center">
                  <EmptyStateIcon className="w-7 h-7 text-gray-400" />
                </div>
                <p className="text-sm text-gray-500 mb-4">No upcoming events</p>
                <Link
                  href="/browse"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-600 text-sm font-medium transition-colors"
                >
                  <SearchIcon className="w-4 h-4" />
                  Browse Events
                </Link>
              </div>
            )}
          </div>

          {/* Recent Registrations */}
          <div className="bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg">
                  <TicketIcon className="w-4 h-4 text-white" />
                </div>
                <h3 className="text-base font-semibold text-gray-900">My Registrations</h3>
              </div>
              {registrations.length > 0 && (
                <Link href="/registrations" className="text-sm text-primary font-medium hover:text-primary-600">
                  View all
                </Link>
              )}
            </div>

            {loading ? (
              <div className="p-6">
                <div className="animate-pulse space-y-4">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-16 bg-gray-100 rounded-lg"></div>
                  ))}
                </div>
              </div>
            ) : registrations.length > 0 ? (
              <div className="divide-y divide-gray-50">
                {registrations.slice(0, 5).map((registration) => (
                  <div key={registration.id} className="px-6 py-4 hover:bg-gray-50 transition-colors">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-semibold text-gray-900 truncate">
                          {registration.event?.name || registration.event?.title || 'Event'}
                        </h4>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-xs text-gray-500">
                            {registration.event?.start_date ? formatDate(registration.event.start_date) : ''}
                          </span>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            registration.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                            registration.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                            registration.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {registration.status}
                          </span>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-sm font-semibold text-gray-900">
                          {Number(registration.total_amount) > 0 ? `$${registration.total_amount}` : 'Free'}
                        </p>
                        {registration.confirmation_code && (
                          <p className="text-xs text-gray-400 font-mono mt-0.5">
                            {registration.confirmation_code}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-10 text-center">
                <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-gray-100 flex items-center justify-center">
                  <TicketIcon className="w-7 h-7 text-gray-400" />
                </div>
                <p className="text-sm text-gray-500 mb-4">No registrations yet</p>
                <Link
                  href="/browse"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-600 text-sm font-medium transition-colors"
                >
                  <SearchIcon className="w-4 h-4" />
                  Find an Event
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}
