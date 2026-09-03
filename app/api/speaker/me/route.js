import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// GET /api/speaker/me — speaker rows + their events for the current user.
// Available to speaker / admin / super_admin so admins can view things in
// the speaker context if needed (admin acting as).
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

  if (!profile || !['speaker', 'admin', 'super_admin'].includes(profile.role)) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: speakers, error } = await adminClient
    .from('speakers')
    .select(`
      *,
      event:events(
        id, title, slug, start_date, end_date, timezone,
        venue_name, venue_city, is_virtual, virtual_platform,
        status
      )
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Speaker me error:', error)
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({ speakers: speakers || [] })
}
