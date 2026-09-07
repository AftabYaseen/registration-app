import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const VALID_TYPES = ['text','textarea','select','multiselect','checkbox','number','date','email','phone']

// GET /api/events/[id]/custom-fields — public for published events
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params
    const adminClient = createAdminClient()

    const { data: event } = await adminClient
      .from('events').select('id, status, created_by').eq('id', eventId).single()
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })

    let canSee = event.status === 'published'
    if (!canSee) {
      const serverClient = await createServerClient()
      const { data: { user } } = await serverClient.auth.getUser()
      if (user) {
        const { data: profile } = await adminClient
          .from('user_profiles').select('role').eq('id', user.id).single()
        canSee = (user.id === event.created_by) || ['admin','super_admin'].includes(profile?.role)
      }
    }
    if (!canSee) return Response.json({ error: 'Forbidden' }, { status: 403 })

    const { data: fields, error } = await adminClient
      .from('event_custom_fields')
      .select('id, field_key, label, field_type, placeholder, options, required, sort_order, applies_to_ticket_types')
      .eq('event_id', eventId)
      .order('sort_order')

    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ fields: fields || [] })
  } catch (err) {
    console.error('Custom fields GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/events/[id]/custom-fields — create a custom field (organizer/admin)
export async function POST(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const [{ data: profile }, { data: event }] = await Promise.all([
      adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
      adminClient.from('events').select('id, created_by').eq('id', eventId).single()
    ])

    if (!profile || !['organizer','admin','super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (profile.role === 'organizer' && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const { field_key, label, field_type, placeholder, options, required, sort_order, applies_to_ticket_types } = body

    if (!field_key || !/^[a-z][a-z0-9_]{0,49}$/.test(field_key)) {
      return Response.json({ error: 'field_key must be lowercase letters/digits/underscores, starting with a letter, max 50 chars' }, { status: 400 })
    }
    if (!label?.trim()) return Response.json({ error: 'label is required' }, { status: 400 })
    if (!VALID_TYPES.includes(field_type)) {
      return Response.json({ error: `field_type must be one of: ${VALID_TYPES.join(', ')}` }, { status: 400 })
    }
    if (['select','multiselect'].includes(field_type) && (!Array.isArray(options) || options.length === 0)) {
      return Response.json({ error: 'options array required for select/multiselect fields' }, { status: 400 })
    }

    const { data, error } = await adminClient
      .from('event_custom_fields')
      .insert({
        event_id: eventId,
        field_key,
        label: label.trim(),
        field_type,
        placeholder: placeholder?.trim() || null,
        options: ['select','multiselect'].includes(field_type) ? options : null,
        required: !!required,
        sort_order: sort_order ?? 0,
        applies_to_ticket_types: Array.isArray(applies_to_ticket_types) && applies_to_ticket_types.length > 0
          ? applies_to_ticket_types
          : null
      })
      .select()
      .single()

    if (error) {
      if (error.code === '23505') return Response.json({ error: `A field with key "${field_key}" already exists for this event` }, { status: 409 })
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ field: data }, { status: 201 })
  } catch (err) {
    console.error('Custom fields POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/events/[id]/custom-fields?field_id=<uuid>
export async function DELETE(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const [{ data: profile }, { data: event }] = await Promise.all([
      adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
      adminClient.from('events').select('id, created_by').eq('id', eventId).single()
    ])

    if (!profile || !['organizer','admin','super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (profile.role === 'organizer' && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const fieldId = searchParams.get('field_id')
    if (!fieldId) return Response.json({ error: 'field_id required' }, { status: 400 })

    const { error } = await adminClient
      .from('event_custom_fields')
      .delete()
      .eq('id', fieldId)
      .eq('event_id', eventId)

    if (error) return Response.json({ error: error.message }, { status: 500 })

    return Response.json({ deleted: true })
  } catch (err) {
    console.error('Custom fields DELETE error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH /api/events/[id]/custom-fields — reorder fields (sort_order)
export async function PATCH(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const [{ data: profile }, { data: event }] = await Promise.all([
      adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
      adminClient.from('events').select('id, created_by').eq('id', eventId).single()
    ])

    if (!profile || !['organizer','admin','super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (profile.role === 'organizer' && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    // body.order: [{ id: uuid, sort_order: int }, ...]
    const order = Array.isArray(body.order) ? body.order : []

    await Promise.all(order.map(({ id, sort_order }) =>
      adminClient.from('event_custom_fields')
        .update({ sort_order })
        .eq('id', id)
        .eq('event_id', eventId)
    ))

    return Response.json({ reordered: true })
  } catch (err) {
    console.error('Custom fields PATCH error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
