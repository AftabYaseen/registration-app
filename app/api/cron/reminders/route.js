import { createClient } from '@supabase/supabase-js'
import { sendReminderEmail } from '@/lib/email/send'

// GET /api/cron/reminders
//
// Called by Vercel Cron daily at 09:00 UTC (see vercel.json).
// Finds confirmed registrations for events starting in the next 20–28 hours
// that haven't had a reminder sent yet, emails each attendee, and stamps
// reminder_sent_at so they never get a duplicate.
//
// Protected by CRON_SECRET — Vercel sends this automatically as the
// Authorization header when invoking cron routes. Set the same value
// as an environment variable in your Vercel project settings.

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export const dynamic = 'force-dynamic'

export async function GET(request) {
  // Verify the request came from Vercel Cron (or a manual test with the secret).
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const adminClient = createAdminClient()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || ''

  // Window: events starting between now+20h and now+28h.
  // Running daily at 9am means this catches anything starting 9am–5pm the
  // following day, which reliably sends one reminder ~24h before.
  const now = new Date()
  const windowStart = new Date(now.getTime() + 20 * 60 * 60 * 1000).toISOString()
  const windowEnd   = new Date(now.getTime() + 28 * 60 * 60 * 1000).toISOString()

  // Find events in the window
  const { data: events, error: eventsError } = await adminClient
    .from('events')
    .select('id, title, short_description, description, start_date, end_date, is_virtual, virtual_platform, virtual_link, venue_name, venue_city, venue_country, contact_email')
    .gte('start_date', windowStart)
    .lte('start_date', windowEnd)
    .eq('status', 'published')

  if (eventsError) {
    console.error('[cron/reminders] Events query error:', eventsError)
    return Response.json({ error: eventsError.message }, { status: 500 })
  }

  if (!events || events.length === 0) {
    return Response.json({ sent: 0, skipped: 0, message: 'No events in window' })
  }

  const eventIds = events.map(e => e.id)
  const eventById = Object.fromEntries(events.map(e => [e.id, e]))

  // Find confirmed registrations for those events with no reminder sent yet
  const { data: registrations, error: regsError } = await adminClient
    .from('registrations')
    .select('id, confirmation_code, event_id, user_id, quantity')
    .in('event_id', eventIds)
    .in('status', ['confirmed', 'checked_in'])
    .is('reminder_sent_at', null)

  if (regsError) {
    console.error('[cron/reminders] Registrations query error:', regsError)
    return Response.json({ error: regsError.message }, { status: 500 })
  }

  if (!registrations || registrations.length === 0) {
    return Response.json({ sent: 0, skipped: 0, message: 'No registrations to remind' })
  }

  // Fetch emails for all users in one query
  const userIds = [...new Set(registrations.map(r => r.user_id))]
  const { data: profiles } = await adminClient
    .from('user_profiles')
    .select('id, email')
    .in('id', userIds)

  const emailByUserId = Object.fromEntries((profiles || []).map(p => [p.id, p.email]))

  let sent = 0
  let failed = 0
  const sentIds = []

  for (const reg of registrations) {
    const email = emailByUserId[reg.user_id]
    if (!email) { failed++; continue }

    const event = eventById[reg.event_id]
    if (!event) { failed++; continue }

    const result = await sendReminderEmail({ to: email, registration: reg, event, appUrl })

    if (result.sent || result.skipped) {
      sentIds.push(reg.id)
      sent++
    } else {
      console.error(`[cron/reminders] Failed to send to ${email}:`, result.error)
      failed++
    }
  }

  // Stamp reminder_sent_at in a single batch
  if (sentIds.length > 0) {
    const { error: stampError } = await adminClient
      .from('registrations')
      .update({ reminder_sent_at: new Date().toISOString() })
      .in('id', sentIds)

    if (stampError) {
      console.error('[cron/reminders] Failed to stamp reminder_sent_at:', stampError)
    }
  }

  console.log(`[cron/reminders] done — sent: ${sent}, failed: ${failed}`)
  return Response.json({ sent, failed, total: registrations.length })
}
