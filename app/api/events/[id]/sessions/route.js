import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

// GET /api/events/[id]/sessions — public read of agenda for published events
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params
    const adminClient = createAdminClient()

    const { data: event } = await adminClient
      .from('events')
      .select('id, status, created_by')
      .eq('id', eventId)
      .single()

    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })

    // Allow public access to published events; organizer/admin can see drafts too
    let canSee = event.status === 'published'
    if (!canSee) {
      const serverClient = await createServerClient()
      const { data: { user } } = await serverClient.auth.getUser()
      if (user) {
        const { data: profile } = await adminClient
          .from('user_profiles').select('role').eq('id', user.id).single()
        canSee = (user.id === event.created_by) || ['admin', 'super_admin'].includes(profile?.role)
      }
    }
    if (!canSee) return Response.json({ error: 'Forbidden' }, { status: 403 })

    const { data: sessions, error } = await adminClient
      .from('event_sessions')
      .select('id, title, description, session_type, starts_at, ends_at, location, capacity, speaker_ids')
      .eq('event_id', eventId)
      .order('starts_at')

    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ sessions: sessions || [] })
  } catch (err) {
    console.error('Sessions GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/events/[id]/sessions — organizer/admin create a session
export async function POST(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const [{ data: profile }, { data: event }] = await Promise.all([
      adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
      adminClient.from('events').select('id, created_by').eq('id', eventId).single()
    ])

    if (!profile || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (profile.role === 'organizer' && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const { title, description, session_type, starts_at, ends_at, location, capacity, speaker_ids } = body

    if (!title?.trim()) return Response.json({ error: 'title is required' }, { status: 400 })
    if (!starts_at) return Response.json({ error: 'starts_at is required' }, { status: 400 })
    if (!ends_at) return Response.json({ error: 'ends_at is required' }, { status: 400 })
    if (new Date(ends_at) <= new Date(starts_at)) {
      return Response.json({ error: 'ends_at must be after starts_at' }, { status: 400 })
    }

    const { data, error } = await adminClient
      .from('event_sessions')
      .insert({
        event_id: eventId,
        title: title.trim(),
        description: description?.trim() || null,
        session_type: session_type || 'talk',
        starts_at,
        ends_at,
        location: location?.trim() || null,
        capacity: capacity ? parseInt(capacity) : null,
        speaker_ids: Array.isArray(speaker_ids) ? speaker_ids : []
      })
      .select()
      .single()

    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ session: data }, { status: 201 })
  } catch (err) {
    console.error('Sessions POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/events/[id]/sessions?session_id=<uuid>
export async function DELETE(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const [{ data: profile }, { data: event }] = await Promise.all([
      adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
      adminClient.from('events').select('id, created_by').eq('id', eventId).single()
    ])

    if (!profile || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (profile.role === 'organizer' && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('session_id')
    if (!sessionId) return Response.json({ error: 'session_id required' }, { status: 400 })

    const { error } = await adminClient
      .from('event_sessions')
      .delete()
      .eq('id', sessionId)
      .eq('event_id', eventId)

    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ deleted: true })
  } catch (err) {
    console.error('Sessions DELETE error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
