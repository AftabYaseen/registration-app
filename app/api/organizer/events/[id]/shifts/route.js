import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

async function verifyOrganizerAccess(eventId, user, adminClient) {
  const [{ data: profile }, { data: event }] = await Promise.all([
    adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
    adminClient.from('events').select('id, created_by').eq('id', eventId).single()
  ])
  if (!profile || !['organizer','admin','super_admin'].includes(profile.role)) return null
  if (!event) return null
  if (profile.role === 'organizer' && event.created_by !== user.id) return null
  return profile
}

// GET /api/organizer/events/[id]/shifts
// Returns open shifts with claim counts and claimant names
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const profile = await verifyOrganizerAccess(eventId, user, adminClient)
    if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 })

    const { data: shifts, error } = await adminClient
      .from('open_shifts')
      .select(`
        *,
        shift_claims (
          id,
          user_id,
          claimed_at,
          user_profiles ( first_name, last_name, email )
        )
      `)
      .eq('event_id', eventId)
      .order('shift_start', { nullsFirst: true })

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ shifts: shifts || [] })
  } catch (err) {
    console.error('Shifts GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/organizer/events/[id]/shifts
export async function POST(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const profile = await verifyOrganizerAccess(eventId, user, adminClient)
    if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 })

    const body = await request.json().catch(() => ({}))
    const { shift_name, shift_start, shift_end, location, notes, max_volunteers } = body

    if (!shift_name?.trim()) return Response.json({ error: 'shift_name is required' }, { status: 400 })

    const max = parseInt(max_volunteers) || 1
    const { data, error } = await adminClient
      .from('open_shifts')
      .insert({
        event_id: eventId,
        shift_name: shift_name.trim(),
        shift_start: shift_start || null,
        shift_end: shift_end || null,
        location: location?.trim() || null,
        notes: notes?.trim() || null,
        max_volunteers: Math.min(Math.max(max, 1), 100),
        created_by: user.id,
      })
      .select()
      .single()

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ shift: data }, { status: 201 })
  } catch (err) {
    console.error('Shifts POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/organizer/events/[id]/shifts?shift_id=<uuid>
export async function DELETE(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const profile = await verifyOrganizerAccess(eventId, user, adminClient)
    if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 })

    const { searchParams } = new URL(request.url)
    const shiftId = searchParams.get('shift_id')
    if (!shiftId) return Response.json({ error: 'shift_id required' }, { status: 400 })

    const { error } = await adminClient
      .from('open_shifts')
      .delete()
      .eq('id', shiftId)
      .eq('event_id', eventId)

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ deleted: true })
  } catch (err) {
    console.error('Shifts DELETE error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
