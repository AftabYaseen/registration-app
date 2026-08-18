import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const ALLOWED_ROLES = ['organizer', 'admin', 'super_admin']

// GET /api/organizer/reports
// Returns aggregate stats for all events owned by the current organizer.
export async function GET() {
  try {
    // 1. Authenticate the user via cookie-based session
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()

    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 2. Fetch profile and verify role
    const adminClient = createAdminClient()
    const { data: profile, error: profileError } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return Response.json({ error: 'Error fetching profile' }, { status: 500 })
    }

    if (!ALLOWED_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // 3. First fetch organizer's events
    const eventsRes = await adminClient
      .from('events')
      .select('id, title, start_date, status')
      .eq('created_by', user.id)
      .order('start_date', { ascending: false })

    if (eventsRes.error) {
      console.error('Organizer reports events query error:', eventsRes.error)
      return Response.json({ error: eventsRes.error.message }, { status: 500 })
    }

    const events = eventsRes.data || []
    const eventIds = events.map(e => e.id)

    // Only fetch registrations for this organizer's events (not ALL registrations)
    let regs = []
    if (eventIds.length > 0) {
      const regsRes = await adminClient
        .from('registrations')
        .select('id, event_id, total_amount, status, payment_status, checked_in_at')
        .in('event_id', eventIds)

      if (regsRes.error) {
        console.error('Organizer reports registrations query error:', regsRes.error)
        return Response.json({ error: regsRes.error.message }, { status: 500 })
      }
      regs = regsRes.data || []
    }

    // 4. Compute aggregate stats
    const totalEvents = events.length
    const activeEvents = events.filter(
      e => e.status === 'published' || e.status === 'registration_open'
    ).length

    const nonCancelled = regs.filter(r => r.status !== 'cancelled')
    const totalRegistrations = nonCancelled.length
    const checkedInCount = regs.filter(r => r.checked_in_at).length

    // Revenue: sum total_amount for paid registrations only.
    // Filter on payment_status (not status) so checked-in attendees aren't excluded,
    // and so confirmed-but-unpaid pending registrations don't inflate the total.
    const paidRegs = regs.filter(
      r => r.status !== 'cancelled' && r.payment_status === 'paid'
    )
    const totalRevenue = paidRegs.reduce(
      (sum, r) => sum + (Number(r.total_amount) || 0), 0
    )

    // 5. Per-event breakdown
    const perEventMap = {}
    for (const event of events) {
      perEventMap[event.id] = {
        id: event.id,
        title: event.title,
        start_date: event.start_date,
        status: event.status,
        registrations: 0,
        checked_in: 0,
        revenue: 0
      }
    }

    for (const r of nonCancelled) {
      if (perEventMap[r.event_id]) {
        perEventMap[r.event_id].registrations += 1
      }
    }

    for (const r of regs) {
      if (r.checked_in_at && perEventMap[r.event_id]) {
        perEventMap[r.event_id].checked_in += 1
      }
    }

    for (const r of paidRegs) {
      if (perEventMap[r.event_id]) {
        perEventMap[r.event_id].revenue += Number(r.total_amount) || 0
      }
    }

    const eventsBreakdown = Object.values(perEventMap)

    return Response.json({
      stats: {
        totalEvents,
        activeEvents,
        totalRegistrations,
        checkedInCount,
        totalRevenue
      },
      events: eventsBreakdown
    }, {
      headers: {
        'Cache-Control': 'private, max-age=30, stale-while-revalidate=60'
      }
    })
  } catch (err) {
    console.error('Organizer reports API error:', err)
    return Response.json(
      { error: 'Internal server error', details: err.message },
      { status: 500 }
    )
  }
}
