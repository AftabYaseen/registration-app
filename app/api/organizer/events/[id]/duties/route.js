import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const ALLOWED_ROLES = ['organizer', 'admin', 'super_admin']

async function verifyOrganizerAccess(eventId) {
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (!user) return { error: 'Unauthorized', status: 401 }

  const adminClient = createAdminClient()
  const [{ data: profile }, { data: event }] = await Promise.all([
    adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
    adminClient.from('events').select('id, created_by').eq('id', eventId).single()
  ])

  if (!profile || !ALLOWED_ROLES.includes(profile.role)) return { error: 'Forbidden', status: 403 }
  if (!event) return { error: 'Event not found', status: 404 }
  if (profile.role === 'organizer' && event.created_by !== user.id) return { error: 'Forbidden', status: 403 }

  return { user, profile, adminClient }
}

// GET /api/organizer/events/[id]/duties — list duties for this event + staff users with access
export async function GET(request, { params }) {
  const { id: eventId } = await params
  const ctx = await verifyOrganizerAccess(eventId)
  if (ctx.error) return Response.json({ error: ctx.error }, { status: ctx.status })
  const { adminClient } = ctx

  const [{ data: duties }, { data: staffUsers }] = await Promise.all([
    adminClient
      .from('staff_duties')
      .select('id, user_id, duty_name, shift_start, shift_end, location, notes, created_at')
      .eq('event_id', eventId)
      .order('shift_start', { ascending: true, nullsFirst: false }),
    adminClient
      .from('user_profiles')
      .select('id, first_name, last_name, email, role')
      .in('role', ['staff', 'volunteer', 'admin', 'super_admin'])
      .order('first_name')
  ])

  const userMap = Object.fromEntries((staffUsers || []).map(u => [u.id, u]))

  return Response.json({
    duties: (duties || []).map(d => ({ ...d, staff: userMap[d.user_id] || null })),
    staff_users: staffUsers || []
  })
}

// POST /api/organizer/events/[id]/duties — create a duty assignment
export async function POST(request, { params }) {
  const { id: eventId } = await params
  const ctx = await verifyOrganizerAccess(eventId)
  if (ctx.error) return Response.json({ error: ctx.error }, { status: ctx.status })
  const { user, adminClient } = ctx

  const body = await request.json().catch(() => ({}))
  const { user_id, duty_name, shift_start, shift_end, location, notes } = body

  if (!user_id) return Response.json({ error: 'user_id is required' }, { status: 400 })
  if (!duty_name?.trim()) return Response.json({ error: 'duty_name is required' }, { status: 400 })

  const { data, error } = await adminClient
    .from('staff_duties')
    .upsert(
      {
        event_id: eventId,
        user_id,
        duty_name: duty_name.trim(),
        shift_start: shift_start || null,
        shift_end: shift_end || null,
        location: location?.trim() || null,
        notes: notes?.trim() || null,
        created_by: user.id
      },
      { onConflict: 'event_id,user_id,duty_name' }
    )
    .select()
    .single()

  if (error) return Response.json({ error: error.message }, { status: 500 })

  return Response.json({ duty: data }, { status: 201 })
}

// DELETE /api/organizer/events/[id]/duties?duty_id=<uuid> — remove a duty
export async function DELETE(request, { params }) {
  const { id: eventId } = await params
  const ctx = await verifyOrganizerAccess(eventId)
  if (ctx.error) return Response.json({ error: ctx.error }, { status: ctx.status })
  const { adminClient } = ctx

  const { searchParams } = new URL(request.url)
  const dutyId = searchParams.get('duty_id')
  if (!dutyId) return Response.json({ error: 'duty_id query param required' }, { status: 400 })

  const { error } = await adminClient
    .from('staff_duties')
    .delete()
    .eq('id', dutyId)
    .eq('event_id', eventId)

  if (error) return Response.json({ error: error.message }, { status: 500 })

  return Response.json({ deleted: true })
}
