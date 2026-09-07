import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

// GET /api/staff/duties — return all duty assignments for the current staff user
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

    if (!profile || !['staff', 'volunteer', 'admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data: duties, error } = await adminClient
      .from('staff_duties')
      .select('id, event_id, duty_name, shift_start, shift_end, location, notes, created_at')
      .eq('user_id', user.id)
      .order('shift_start', { ascending: true, nullsFirst: false })

    if (error) return Response.json({ error: error.message }, { status: 500 })

    // Fetch event titles
    const eventIds = [...new Set((duties || []).map(d => d.event_id))]
    const { data: events } = eventIds.length > 0
      ? await adminClient.from('events').select('id, title, start_date').in('id', eventIds)
      : { data: [] }

    const eventMap = Object.fromEntries((events || []).map(e => [e.id, e]))

    return Response.json({
      duties: (duties || []).map(d => ({ ...d, event: eventMap[d.event_id] || null }))
    })
  } catch (err) {
    console.error('Staff duties GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
