import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const ALLOWED_ROLES = ['staff','volunteer','admin','super_admin']

// GET /api/staff/resources?event_id=<uuid> (optional filter)
export async function GET(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles').select('role').eq('id', user.id).single()

    if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const eventId = searchParams.get('event_id')

    let query = adminClient
      .from('event_resources')
      .select('*, event:events(id, title, start_date)')
      .contains('visible_to', [profile.role])
      .order('created_at')

    if (eventId) query = query.eq('event_id', eventId)

    const { data: resources, error } = await query
    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ resources: resources || [] })
  } catch (err) {
    console.error('Staff resources GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
