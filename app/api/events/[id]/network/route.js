import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

// GET /api/events/[id]/network
// Returns attendees who have opted into the networking directory for this event.
// Only confirmed registrants of the same event can see the directory.
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()

    // Verify caller has a confirmed registration for this event
    const { data: myReg } = await adminClient
      .from('registrations')
      .select('id, status')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('status', 'confirmed')
      .maybeSingle()

    if (!myReg) {
      // Check if admin/organizer can still see
      const { data: profile } = await adminClient
        .from('user_profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      if (!profile || !['admin', 'super_admin', 'organizer'].includes(profile.role)) {
        return Response.json({ error: 'Only confirmed attendees can view the networking directory' }, { status: 403 })
      }
    }

    // Get all confirmed registrations for this event
    const { data: regs } = await adminClient
      .from('registrations')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('status', 'confirmed')
      .neq('user_id', user.id)

    const userIds = (regs || []).map(r => r.user_id).filter(Boolean)
    if (userIds.length === 0) return Response.json({ attendees: [], my_profile: null })

    // Fetch profiles that opted in
    const { data: profiles } = await adminClient
      .from('user_profiles')
      .select('id, first_name, last_name, company, job_title, networking_bio')
      .in('id', userIds)
      .eq('networking_visible', true)

    // Also fetch current user's networking profile for showing their opt-in status
    const { data: myProfile } = await adminClient
      .from('user_profiles')
      .select('first_name, last_name, company, job_title, networking_visible, networking_bio')
      .eq('id', user.id)
      .single()

    return Response.json({
      attendees: profiles || [],
      my_profile: myProfile || null,
      total_registered: userIds.length
    })
  } catch (err) {
    console.error('Network GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH /api/events/[id]/network
// Toggle the current user's networking visibility and update their networking bio.
// Body: { networking_visible: boolean, networking_bio?: string }
export async function PATCH(request, { params }) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const updates = {}
    if (typeof body.networking_visible === 'boolean') updates.networking_visible = body.networking_visible
    if (typeof body.networking_bio === 'string') updates.networking_bio = body.networking_bio.slice(0, 500)

    if (Object.keys(updates).length === 0) {
      return Response.json({ error: 'Nothing to update' }, { status: 400 })
    }

    const adminClient = createAdminClient()
    const { data, error } = await adminClient
      .from('user_profiles')
      .update(updates)
      .eq('id', user.id)
      .select('networking_visible, networking_bio')
      .single()

    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ updated: true, ...data })
  } catch (err) {
    console.error('Network PATCH error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
