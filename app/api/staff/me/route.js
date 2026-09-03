import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// GET /api/staff/me — staff assignments + their events for the current user.
export async function GET() {
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const adminClient = createAdminClient()
  const { data: profile } = await adminClient
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!profile || !['staff', 'admin', 'super_admin'].includes(profile.role)) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: assignments, error } = await adminClient
    .from('staff_assignments')
    .select(`
      *,
      event:events(
        id, title, slug, start_date, end_date, timezone,
        venue_name, venue_city, is_virtual, virtual_platform,
        status
      )
    `)
    .eq('user_id', user.id)
    .order('shift_start', { ascending: true, nullsFirst: false })

  if (error) {
    console.error('Staff me error:', error)
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({ assignments: assignments || [] })
}
