import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// GET /api/admin/reports — analytics aggregates for the reports page.
// Admin / super_admin only.
export async function GET() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const now = new Date()
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    // Pull everything we need in parallel
    const [eventsRes, regsRes, profilesRes] = await Promise.all([
      adminClient
        .from('events')
        .select('id, title, status, start_date, end_date, created_at'),
      adminClient
        .from('registrations')
        .select('id, event_id, total_amount, quantity, status, payment_status, checked_in_at, created_at, user_id'),
      adminClient
        .from('user_profiles')
        .select('id, role, company')
    ])

    if (eventsRes.error) {
      console.error('Reports events query error:', eventsRes.error)
      return Response.json({ error: eventsRes.error.message }, { status: 500 })
    }
    if (regsRes.error) {
      console.error('Reports registrations query error:', regsRes.error)
      return Response.json({ error: regsRes.error.message }, { status: 500 })
    }

    const events = eventsRes.data || []
    const regs = regsRes.data || []
    const profiles = profilesRes.data || []

    const eventById = Object.fromEntries(events.map(e => [e.id, e]))

    // ---------- KPIs ----------
    const activeEvents = events.filter(e =>
      e.status === 'published' || e.status === 'registration_open'
    ).length

    const upcomingEvents = events.filter(e =>
      e.start_date && new Date(e.start_date) > now
    ).length

    const nonCancelled = regs.filter(r => r.status !== 'cancelled')
    const totalRegistrations = nonCancelled.length
    const totalRevenue = nonCancelled.reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0)

    const checkedInCount = regs.filter(r => r.checked_in_at).length
    const checkInRate = totalRegistrations > 0
      ? Math.round((checkedInCount / totalRegistrations) * 1000) / 10
      : 0

    // ---------- Registrations over time (last 30 days) ----------
    const dayKey = (d) => d.toISOString().slice(0, 10)
    const buckets = {}
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
      buckets[dayKey(d)] = { date: dayKey(d), count: 0, revenue: 0 }
    }
    for (const r of nonCancelled) {
      if (!r.created_at) continue
      const d = new Date(r.created_at)
      if (d < thirtyDaysAgo) continue
      const key = dayKey(d)
      if (buckets[key]) {
        buckets[key].count += 1
        buckets[key].revenue += Number(r.total_amount) || 0
      }
    }
    const registrationsOverTime = Object.values(buckets)

    // ---------- Top events by registrations / revenue ----------
    const perEvent = {}
    for (const r of nonCancelled) {
      const key = r.event_id
      if (!key) continue
      if (!perEvent[key]) {
        perEvent[key] = {
          id: key,
          title: eventById[key]?.title || 'Unknown event',
          status: eventById[key]?.status || null,
          start_date: eventById[key]?.start_date || null,
          registrations: 0,
          revenue: 0,
          checkedIn: 0
        }
      }
      perEvent[key].registrations += 1
      perEvent[key].revenue += Number(r.total_amount) || 0
    }
    for (const r of regs) {
      if (r.checked_in_at && perEvent[r.event_id]) {
        perEvent[r.event_id].checkedIn += 1
      }
    }

    const perEventArr = Object.values(perEvent)
    const topByRegistrations = [...perEventArr]
      .sort((a, b) => b.registrations - a.registrations)
      .slice(0, 10)
    const topByRevenue = [...perEventArr]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)

    const checkInByEvent = perEventArr
      .filter(e => e.registrations > 0)
      .map(e => ({
        ...e,
        rate: Math.round((e.checkedIn / e.registrations) * 1000) / 10
      }))
      .sort((a, b) => b.rate - a.rate)
      .slice(0, 10)

    // ---------- Demographics ----------
    // Role distribution (all registered profiles)
    const roleCounts = {}
    for (const p of profiles) {
      const r = p.role || 'unknown'
      roleCounts[r] = (roleCounts[r] || 0) + 1
    }
    const roleDistribution = Object.entries(roleCounts)
      .map(([role, count]) => ({ role, count }))
      .sort((a, b) => b.count - a.count)

    // Registration status breakdown
    const statusCounts = { confirmed: 0, pending: 0, cancelled: 0, other: 0 }
    for (const r of regs) {
      const s = r.status
      if (s === 'confirmed') statusCounts.confirmed++
      else if (s === 'pending') statusCounts.pending++
      else if (s === 'cancelled') statusCounts.cancelled++
      else statusCounts.other++
    }
    const registrationStatusBreakdown = Object.entries(statusCounts)
      .filter(([, v]) => v > 0)
      .map(([status, count]) => ({ status, count }))

    // Payment breakdown: free vs paid
    const paidRegs = nonCancelled.filter(r => r.total_amount > 0)
    const freeRegs = nonCancelled.filter(r => !r.total_amount || r.total_amount === 0)
    const paymentBreakdown = [
      { type: 'Paid', count: paidRegs.length, revenue: paidRegs.reduce((s, r) => s + (Number(r.total_amount) || 0), 0) },
      { type: 'Free', count: freeRegs.length, revenue: 0 }
    ]

    // Top companies by attendee count (from registrant profiles)
    const regUserIds = new Set(regs.filter(r => r.status !== 'cancelled').map(r => r.user_id))
    const companyCounts = {}
    for (const p of profiles) {
      if (!regUserIds.has(p.id)) continue
      const c = (p.company || '').trim()
      if (!c) continue
      companyCounts[c] = (companyCounts[c] || 0) + 1
    }
    const topCompanies = Object.entries(companyCounts)
      .map(([company, count]) => ({ company, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)

    return Response.json({
      kpis: {
        totalEvents: events.length,
        activeEvents,
        upcomingEvents,
        totalRegistrations,
        totalRevenue,
        checkedInCount,
        checkInRate
      },
      registrationsOverTime,
      topByRegistrations,
      topByRevenue,
      checkInByEvent,
      demographics: {
        roleDistribution,
        registrationStatusBreakdown,
        paymentBreakdown,
        topCompanies
      },
      generatedAt: now.toISOString()
    })
  } catch (err) {
    console.error('Admin reports API error:', err)
    return Response.json({ error: 'Internal server error', details: err.message }, { status: 500 })
  }
}
