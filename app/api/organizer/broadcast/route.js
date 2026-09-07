import { createAdminClient } from '@/lib/supabase/admin'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { sendBroadcastEmail } from '@/lib/email/send'

async function getAuthenticatedOrganizer() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { user: null, profile: null }

  const adminClient = createAdminClient()
  const { data: profile } = await adminClient
    .from('user_profiles')
    .select('id, role')
    .eq('id', user.id)
    .single()

  return { user, profile }
}

// GET — list this organizer's events; if ?event_id= provided also return ticket_types for that event
export async function GET(request) {
  const { user, profile } = await getAuthenticatedOrganizer()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['organizer', 'admin', 'super_admin'].includes(profile?.role)) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const adminClient = createAdminClient()
  const { searchParams } = new URL(request.url)
  const eventId = searchParams.get('event_id')

  const query = adminClient
    .from('events')
    .select('id, title, start_date, status')
    .order('start_date', { ascending: false })

  if (profile.role === 'organizer') {
    query.eq('created_by', user.id)
  }

  const { data: events, error } = await query
  if (error) return Response.json({ error: error.message }, { status: 500 })

  // If a specific event is selected, return its ticket types for segmentation
  let ticketTypes = []
  if (eventId) {
    // Verify access
    const owned = (events || []).find(e => e.id === eventId)
    if (owned || profile.role !== 'organizer') {
      const { data: tt } = await adminClient
        .from('ticket_types')
        .select('id, name')
        .eq('event_id', eventId)
        .order('name')
      ticketTypes = tt || []
    }
  }

  return Response.json({ events: events || [], ticket_types: ticketTypes })
}

// POST — send a segmented broadcast email to attendees of an event
// Body: { event_id, subject, message, ticket_type_id?, checkin_filter? }
// checkin_filter: 'all' | 'checked_in' | 'not_checked_in'
export async function POST(request) {
  const { user, profile } = await getAuthenticatedOrganizer()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['organizer', 'admin', 'super_admin'].includes(profile?.role)) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json()
  const { event_id, subject, message, ticket_type_id, checkin_filter } = body || {}

  if (!event_id) return Response.json({ error: 'event_id is required' }, { status: 400 })
  if (!subject?.trim()) return Response.json({ error: 'subject is required' }, { status: 400 })
  if (!message?.trim()) return Response.json({ error: 'message is required' }, { status: 400 })
  if (subject.length > 200) return Response.json({ error: 'subject too long (max 200 chars)' }, { status: 400 })

  const adminClient = createAdminClient()

  // Verify organizer owns this event (admins can broadcast any event)
  const eventQuery = adminClient
    .from('events')
    .select('id, title')
    .eq('id', event_id)
    .single()

  if (profile.role === 'organizer') {
    eventQuery.eq('created_by', user.id)
  }

  const { data: event, error: eventError } = await eventQuery
  if (eventError || !event) {
    return Response.json({ error: 'Event not found or access denied' }, { status: 404 })
  }

  // Build registrations query with optional segments
  let regsQuery = adminClient
    .from('registrations')
    .select('id, user_id, checked_in_at, ticket_type_id')
    .eq('event_id', event_id)
    .in('status', ['confirmed', 'checked_in'])

  if (ticket_type_id) {
    regsQuery = regsQuery.eq('ticket_type_id', ticket_type_id)
  }

  if (checkin_filter === 'checked_in') {
    regsQuery = regsQuery.not('checked_in_at', 'is', null)
  } else if (checkin_filter === 'not_checked_in') {
    regsQuery = regsQuery.is('checked_in_at', null)
  }

  const { data: registrations, error: regsError } = await regsQuery

  if (regsError) return Response.json({ error: regsError.message }, { status: 500 })
  if (!registrations || registrations.length === 0) {
    return Response.json({ sent: 0, failed: 0, total: 0, message: 'No matching attendees to email' })
  }

  const userIds = [...new Set(registrations.map(r => r.user_id))]
  const { data: profiles } = await adminClient
    .from('user_profiles')
    .select('id, email')
    .in('id', userIds)

  const emailByUserId = Object.fromEntries((profiles || []).map(p => [p.id, p.email]))
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || ''

  let sent = 0
  let failed = 0

  for (const reg of registrations) {
    const email = emailByUserId[reg.user_id]
    if (!email) { failed++; continue }

    const result = await sendBroadcastEmail({
      to: email,
      subject: subject.trim(),
      body: message.trim(),
      eventTitle: event.title,
      appUrl
    })

    if (result.sent || result.skipped) {
      sent++
    } else {
      console.error(`[broadcast] Failed to send to ${email}:`, result.error)
      failed++
    }
  }

  return Response.json({ sent, failed, total: registrations.length })
}
