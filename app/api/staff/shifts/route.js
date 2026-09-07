import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const ALLOWED_ROLES = ['staff', 'volunteer', 'admin', 'super_admin']

// GET /api/staff/shifts?event_id=<uuid>
// Returns open shifts with claim counts; marks which ones the user has claimed
export async function GET(request) {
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

    if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const eventId = searchParams.get('event_id')

    let query = adminClient
      .from('open_shifts')
      .select(`
        *,
        events ( title ),
        shift_claims ( id, user_id )
      `)
      .order('shift_start', { nullsFirst: true })

    if (eventId) query = query.eq('event_id', eventId)

    const { data: shifts, error } = await query

    if (error) return Response.json({ error: error.message }, { status: 500 })

    const enriched = (shifts || []).map(s => ({
      ...s,
      claimed_count: s.shift_claims?.length ?? 0,
      is_full: (s.shift_claims?.length ?? 0) >= s.max_volunteers,
      my_claim: s.shift_claims?.find(c => c.user_id === user.id) ?? null,
    }))

    return Response.json({ shifts: enriched })
  } catch (err) {
    console.error('Staff shifts GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/staff/shifts  { shift_id }  — claim a shift
export async function POST(request) {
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

    if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const { shift_id } = body
    if (!shift_id) return Response.json({ error: 'shift_id required' }, { status: 400 })

    // Check capacity before claiming
    const { data: shift } = await adminClient
      .from('open_shifts')
      .select('id, max_volunteers, shift_claims(id)')
      .eq('id', shift_id)
      .single()

    if (!shift) return Response.json({ error: 'Shift not found' }, { status: 404 })
    if ((shift.shift_claims?.length ?? 0) >= shift.max_volunteers) {
      return Response.json({ error: 'This shift is already full' }, { status: 409 })
    }

    const { data, error } = await adminClient
      .from('shift_claims')
      .insert({ shift_id, user_id: user.id })
      .select()
      .single()

    if (error) {
      if (error.code === '23505') return Response.json({ error: 'Already claimed' }, { status: 409 })
      return Response.json({ error: error.message }, { status: 500 })
    }
    return Response.json({ claim: data }, { status: 201 })
  } catch (err) {
    console.error('Staff shifts POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/staff/shifts?shift_id=<uuid>  — unclaim a shift
export async function DELETE(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()

    const { searchParams } = new URL(request.url)
    const shiftId = searchParams.get('shift_id')
    if (!shiftId) return Response.json({ error: 'shift_id required' }, { status: 400 })

    const { error } = await adminClient
      .from('shift_claims')
      .delete()
      .eq('shift_id', shiftId)
      .eq('user_id', user.id)

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ deleted: true })
  } catch (err) {
    console.error('Staff shifts DELETE error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
