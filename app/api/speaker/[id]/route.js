import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// Only fields a speaker is allowed to edit on themselves. Admins can
// edit anything but we use the same allowlist for now to keep things
// safe; admin can hit the table directly if they need to escalate.
const SPEAKER_EDITABLE = new Set([
  'title',
  'bio',
  'company',
  'website_url',
  'social_links',
  'headshot_url',
  'presentation_title',
  'presentation_description',
  'presentation_slides_url',
  'travel_requirements',
  'accommodation_requirements'
])

export async function PATCH(request, { params }) {
  try {
    const { id } = await params
    const body = await request.json()

    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const [{ data: profile }, { data: speaker }] = await Promise.all([
      adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
      adminClient.from('speakers').select('id, user_id').eq('id', id).single()
    ])

    if (!speaker) return Response.json({ error: 'Speaker row not found' }, { status: 404 })

    const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin'
    if (!isAdmin && speaker.user_id !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const update = {}
    for (const [k, v] of Object.entries(body)) {
      if (SPEAKER_EDITABLE.has(k)) update[k] = v === '' ? null : v
    }
    update.updated_at = new Date().toISOString()

    const { data: updated, error } = await adminClient
      .from('speakers')
      .update(update)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Speaker update error:', error)
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ speaker: updated })
  } catch (err) {
    console.error('Speaker PATCH error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
