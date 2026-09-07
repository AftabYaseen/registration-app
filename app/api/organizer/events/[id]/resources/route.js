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

// GET /api/organizer/events/[id]/resources
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const profile = await verifyOrganizerAccess(eventId, user, adminClient)
    if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 })

    const { data: resources, error } = await adminClient
      .from('event_resources')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at')

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ resources: resources || [] })
  } catch (err) {
    console.error('Resources GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/organizer/events/[id]/resources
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
    const { title, description, url, resource_type, visible_to } = body

    if (!title?.trim()) return Response.json({ error: 'title is required' }, { status: 400 })

    const VALID_TYPES = ['document','video','link','note','policy','schedule']
    const type = VALID_TYPES.includes(resource_type) ? resource_type : 'document'
    const visibility = Array.isArray(visible_to) && visible_to.length > 0
      ? visible_to
      : ['staff','volunteer']

    const { data, error } = await adminClient
      .from('event_resources')
      .insert({
        event_id: eventId,
        title: title.trim(),
        description: description?.trim() || null,
        url: url?.trim() || null,
        resource_type: type,
        visible_to: visibility,
        created_by: user.id,
      })
      .select()
      .single()

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ resource: data }, { status: 201 })
  } catch (err) {
    console.error('Resources POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/organizer/events/[id]/resources?resource_id=<uuid>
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
    const resourceId = searchParams.get('resource_id')
    if (!resourceId) return Response.json({ error: 'resource_id required' }, { status: 400 })

    const { error } = await adminClient
      .from('event_resources')
      .delete()
      .eq('id', resourceId)
      .eq('event_id', eventId)

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ deleted: true })
  } catch (err) {
    console.error('Resources DELETE error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
