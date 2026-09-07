import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { sendSpeakerInviteEmail } from '@/lib/email/send'

const ALLOWED_ROLES = ['organizer', 'admin', 'super_admin']

// GET /api/events/[id]/speakers — list speakers for this event
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data: event } = await adminClient
      .from('events')
      .select('id, created_by')
      .eq('id', eventId)
      .single()

    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (!['admin', 'super_admin'].includes(profile.role) && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data: speakers, error } = await adminClient
      .from('speakers')
      .select('id, user_id, status, presentation_title, title, company, bio')
      .eq('event_id', eventId)
      .order('created_at', { ascending: true })

    if (error) return Response.json({ error: error.message }, { status: 500 })

    // Fetch their profiles for display
    const userIds = (speakers || []).map(s => s.user_id).filter(Boolean)
    const { data: profiles } = userIds.length > 0
      ? await adminClient.from('user_profiles').select('id, first_name, last_name, email').in('id', userIds)
      : { data: [] }

    const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]))

    return Response.json({
      speakers: (speakers || []).map(s => ({ ...s, profile: profileMap[s.user_id] || null }))
    })
  } catch (err) {
    console.error('Event speakers GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/events/[id]/speakers — add a speaker by email
// Body: { email: string, send_invite?: boolean }
export async function POST(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const email = (body.email || '').trim().toLowerCase()
    if (!email) return Response.json({ error: 'email is required' }, { status: 400 })

    const adminClient = createAdminClient()

    // Verify organizer owns the event
    const [{ data: profile }, { data: event }] = await Promise.all([
      adminClient.from('user_profiles').select('role, first_name, last_name').eq('id', user.id).single(),
      adminClient.from('events').select('id, title, start_date, venue_name, venue_city, is_virtual, created_by').eq('id', eventId).single()
    ])

    if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (!['admin', 'super_admin'].includes(profile.role) && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Find the user by email via user_profiles
    const { data: targetProfiles } = await adminClient
      .from('user_profiles')
      .select('id, first_name, last_name, email, role')
      .eq('email', email)
      .limit(1)

    const targetProfile = targetProfiles?.[0]
    if (!targetProfile) {
      return Response.json({ error: `No user found with email ${email}` }, { status: 404 })
    }

    // Insert speaker row (ignore duplicate)
    const { data: speakerRow, error: insertErr } = await adminClient
      .from('speakers')
      .upsert(
        { event_id: eventId, user_id: targetProfile.id, status: 'invited' },
        { onConflict: 'event_id,user_id', ignoreDuplicates: true }
      )
      .select()
      .single()

    if (insertErr) {
      return Response.json({ error: insertErr.message }, { status: 500 })
    }

    // Send invite email
    const sendInvite = body.send_invite !== false
    let emailResult = { skipped: true, reason: 'not_requested' }
    if (sendInvite) {
      const eventDate = event.start_date
        ? new Date(event.start_date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
        : null
      const eventVenue = event.is_virtual
        ? 'Online'
        : [event.venue_name, event.venue_city].filter(Boolean).join(', ') || null
      const organizerName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'The organizer'

      emailResult = await sendSpeakerInviteEmail({
        to: email,
        speakerName: [targetProfile.first_name, targetProfile.last_name].filter(Boolean).join(' ') || email,
        eventTitle: event.title,
        eventDate,
        eventVenue,
        organizerName,
        appUrl: process.env.NEXT_PUBLIC_APP_URL || ''
      })
    }

    return Response.json({
      added: true,
      speaker: { ...speakerRow, profile: { first_name: targetProfile.first_name, last_name: targetProfile.last_name, email } },
      email: emailResult
    })
  } catch (err) {
    console.error('Event speakers POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
