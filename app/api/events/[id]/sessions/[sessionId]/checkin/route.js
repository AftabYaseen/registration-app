import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const STAFF_ROLES = ['staff', 'organizer', 'admin', 'super_admin']

// POST /api/events/[id]/sessions/[sessionId]/checkin
// Body: { user_id? } — check in the given user (or self if omitted)
export async function POST(request, { params }) {
  try {
    const { id: eventId, sessionId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles').select('role').eq('id', user.id).single()

    const isStaff = STAFF_ROLES.includes(profile?.role)

    const body = await request.json().catch(() => ({}))

    // Support lookup by email (staff use case from the attendance page)
    let targetUserId = user.id
    if (isStaff) {
      if (body.user_id) {
        targetUserId = body.user_id
      } else if (body.email) {
        const { data: emailProfile } = await adminClient
          .from('user_profiles')
          .select('id')
          .eq('email', body.email.trim().toLowerCase())
          .single()
        if (!emailProfile) return Response.json({ error: `No user found with email ${body.email}` }, { status: 404 })
        targetUserId = emailProfile.id
      }
    }

    // Verify session belongs to this event
    const { data: session } = await adminClient
      .from('event_sessions')
      .select('id, capacity')
      .eq('id', sessionId)
      .eq('event_id', eventId)
      .single()

    if (!session) return Response.json({ error: 'Session not found' }, { status: 404 })

    // Check capacity if set
    if (session.capacity) {
      const { count } = await adminClient
        .from('session_attendance')
        .select('id', { count: 'exact', head: true })
        .eq('session_id', sessionId)

      if (count >= session.capacity) {
        return Response.json({ error: 'Session is at capacity' }, { status: 409 })
      }
    }

    const { data, error } = await adminClient
      .from('session_attendance')
      .upsert(
        { session_id: sessionId, user_id: targetUserId, checked_in_by: user.id },
        { onConflict: 'session_id,user_id', ignoreDuplicates: false }
      )
      .select()
      .single()

    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ checked_in: true, attendance: data })
  } catch (err) {
    console.error('Session check-in error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET /api/events/[id]/sessions/[sessionId]/checkin — attendance list (staff/organizer only)
export async function GET(request, { params }) {
  try {
    const { id: eventId, sessionId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles').select('role').eq('id', user.id).single()

    if (!STAFF_ROLES.includes(profile?.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Verify session belongs to event
    const { data: session } = await adminClient
      .from('event_sessions')
      .select('id, title, capacity')
      .eq('id', sessionId)
      .eq('event_id', eventId)
      .single()

    if (!session) return Response.json({ error: 'Session not found' }, { status: 404 })

    const { data: attendance, error } = await adminClient
      .from('session_attendance')
      .select('id, user_id, checked_in_at, checked_in_by')
      .eq('session_id', sessionId)
      .order('checked_in_at')

    if (error) return Response.json({ error: error.message }, { status: 500 })

    const userIds = (attendance || []).map(a => a.user_id)
    const { data: profiles } = userIds.length > 0
      ? await adminClient.from('user_profiles').select('id, first_name, last_name, email').in('id', userIds)
      : { data: [] }

    const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]))

    return Response.json({
      session,
      attendance: (attendance || []).map(a => ({ ...a, user: profileMap[a.user_id] || null })),
      count: attendance?.length || 0
    })
  } catch (err) {
    console.error('Session attendance GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
