import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { Resend } from 'resend'
import { broadcastEmailHTML } from '@/lib/email/templates'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// POST /api/events/[id]/email
// Body: { subject: string, body: string }
//
// Sends a custom email to all confirmed attendees of the event.
// Only the event's organizer (or an admin) may call this.
// Uses Resend batch send (max 100 per call) to minimise API round-trips.
export async function POST(request, { params: rawParams }) {
  try {
    const { id } = await rawParams

    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()

    // Verify profile
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    const isAdmin = ['admin', 'super_admin'].includes(profile?.role)

    // Load event and verify ownership
    const { data: event } = await adminClient
      .from('events')
      .select('id, title, created_by')
      .eq('id', id)
      .single()

    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (!isAdmin && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const subject = (body.subject || '').trim()
    const message = (body.body || '').trim()

    if (!subject) return Response.json({ error: 'Subject is required' }, { status: 400 })
    if (!message) return Response.json({ error: 'Message body is required' }, { status: 400 })
    if (subject.length > 200) return Response.json({ error: 'Subject must be 200 characters or fewer' }, { status: 400 })

    // Gather confirmed attendee emails
    const { data: registrations, error: regsErr } = await adminClient
      .from('registrations')
      .select('id, user_id')
      .eq('event_id', id)
      .in('status', ['confirmed', 'checked_in'])

    if (regsErr) return Response.json({ error: regsErr.message }, { status: 500 })
    if (!registrations || registrations.length === 0) {
      return Response.json({ sent: 0, failed: 0, total: 0, message: 'No confirmed attendees to email' })
    }

    const userIds = [...new Set(registrations.map(r => r.user_id))]
    const { data: profiles } = await adminClient
      .from('user_profiles')
      .select('id, email')
      .in('id', userIds)

    const emails = (profiles || [])
      .map(p => p.email)
      .filter(Boolean)
      .filter((v, i, a) => a.indexOf(v) === i) // dedupe

    if (emails.length === 0) {
      return Response.json({ sent: 0, failed: 0, total: 0, message: 'No email addresses found' })
    }

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      return Response.json({ error: 'Email service not configured (RESEND_API_KEY missing)' }, { status: 503 })
    }

    const resend = new Resend(apiKey)
    const from   = process.env.EMAIL_FROM || 'onboarding@resend.dev'
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || ''
    const html   = broadcastEmailHTML({ subject, body: message, eventTitle: event.title, appUrl })

    let sent = 0
    let failed = 0

    // Resend batch limit is 100 per call
    const BATCH = 100
    for (let i = 0; i < emails.length; i += BATCH) {
      const chunk = emails.slice(i, i + BATCH)
      const messages = chunk.map(to => ({ from, to, subject, html }))

      try {
        const result = await resend.batch.send(messages)
        // result.data is an array of { id } or null per message
        const successes = (result?.data?.data || []).filter(Boolean).length
        sent   += successes || chunk.length  // fallback: assume all sent if no error
        failed += result?.error ? chunk.length : 0
      } catch (err) {
        console.error('[email/broadcast] batch error:', err)
        failed += chunk.length
      }
    }

    return Response.json({ sent, failed, total: emails.length })
  } catch (err) {
    console.error('Broadcast email error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
