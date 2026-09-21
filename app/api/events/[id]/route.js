import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(request, { params }) {
  try {
    const { id } = await params
    const adminClient = createAdminClient()

    // Determine caller identity and role — unauthenticated callers are allowed
    // to see public event details but must not receive attendee PII.
    let callerRole = null
    let callerId = null
    try {
      const serverClient = await createServerClient()
      const { data: { user } } = await serverClient.auth.getUser()
      if (user?.id) {
        callerId = user.id
        const { data: profile } = await adminClient
          .from('user_profiles')
          .select('role')
          .eq('id', user.id)
          .single()
        callerRole = profile?.role || null
      }
    } catch {
      // unauthenticated — proceed with null identity
    }

    // Fetch the event by itself first — this is the only query that must
    // succeed for the page to render. The previous version wrapped this
    // in a complex join with optional relations; any one of them failing
    // would mask the row and surface as "Event not found".
    const { data: event, error: eventError } = await adminClient
      .from('events')
      .select('*')
      .eq('id', id)
      .single()

    if (eventError) {
      if (eventError.code === 'PGRST116') {
        return Response.json({ error: 'Event not found' }, { status: 404 })
      }
      console.error('Event load error:', eventError)
      return Response.json({ error: eventError.message }, { status: 500 })
    }

    const isAdmin = callerRole === 'admin' || callerRole === 'super_admin'
    const isOwner = callerId && event.created_by === callerId
    const canSeeRegistrations = isAdmin || isOwner

    // Fetch related rows independently so one failure doesn't tank the
    // whole response. Each block uses an explicit FK reference to keep
    // PostgREST from getting confused by multi-path joins.
    const queries = [
      event.created_by
        ? adminClient
            .from('user_profiles')
            .select('id, first_name, last_name, email')
            .eq('id', event.created_by)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      adminClient
        .from('ticket_types')
        .select('*')
        .eq('event_id', id),
    ]

    if (canSeeRegistrations) {
      queries.push(
        adminClient
          .from('registrations')
          .select('*')
          .eq('event_id', id)
      )
    }

    const [organizerRes, ticketTypesRes, registrationsRes] = await Promise.all(queries)

    return Response.json({
      event: {
        ...event,
        organizer: organizerRes.data || null,
        ticket_types: ticketTypesRes.data || [],
        registrations: canSeeRegistrations ? (registrationsRes?.data || []) : []
      }
    })
  } catch (err) {
    console.error('Event API error:', err)
    return Response.json({ error: err?.message || 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(request, { params }) {
  try {
    const { id } = await params
    const body = await request.json()

    // Get authenticated user
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()
    
    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const adminClient = createAdminClient()

    // Get event and user profile
    const [eventResult, profileResult] = await Promise.all([
      adminClient
        .from('events')
        .select('created_by')
        .eq('id', id)
        .single(),
      adminClient
        .from('user_profiles')
        .select('role')
        .eq('id', user.id)
        .single()
    ])

    const event = eventResult.data
    const profile = profileResult.data

    const isAdmin = ['admin', 'super_admin'].includes(profile.role)

    // Check authorization - organizer can only edit own events, admin can edit all
    if (!isAdmin && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Active event limit gate — only applies when opening registration
    const newStatus = body.status ?? body.status
    if (!isAdmin && newStatus === 'registration_open') {
      // Get org limits for this organizer
      const { data: orgProfile } = await adminClient
        .from('user_profiles')
        .select('organization_id')
        .eq('id', user.id)
        .single()

      if (orgProfile?.organization_id) {
        const { data: org } = await adminClient
          .from('organizations')
          .select('max_active_events, purchased_event_slots')
          .eq('id', orgProfile.organization_id)
          .single()

        const limit = (org?.max_active_events ?? 1) + (org?.purchased_event_slots ?? 0)

        // Count events already open for registration (excluding this one)
        const { count: activeCount } = await adminClient
          .from('events')
          .select('id', { count: 'exact', head: true })
          .eq('created_by', user.id)
          .eq('status', 'registration_open')
          .neq('id', id)

        if ((activeCount ?? 0) >= limit) {
          return Response.json({
            error: 'active_event_limit_reached',
            message: `You can only have ${limit} active event${limit === 1 ? '' : 's'} open for registration at once. Close another event or add an extra event slot to continue.`,
            active: activeCount,
            limit,
          }, { status: 402 })
        }
      }
    }

    // Translate legacy field names from older clients to actual columns,
    // and drop any keys that aren't real columns on public.events.
    const allowed = new Set([
      'title', 'description', 'short_description', 'slug',
      'start_date', 'end_date', 'timezone',
      'venue_name', 'venue_address', 'venue_city', 'venue_state',
      'venue_country', 'venue_postal_code',
      'is_virtual', 'virtual_platform', 'virtual_link',
      'max_attendees', 'registration_start_date', 'registration_end_date',
      'status', 'featured_image_url', 'banner_image_url',
      'website_url', 'contact_email', 'tags',
      'tax_enabled', 'tax_rate', 'tax_label'
    ])
    // Only admins can set approval fields — strip them from organizer requests
    if (isAdmin) {
      allowed.add('approval_status')
      allowed.add('approval_notes')
    }
    const aliases = {
      name: 'title',
      venue: 'venue_name',
      address: 'venue_address',
      city: 'venue_city',
      country: 'venue_country',
      capacity: 'max_attendees',
      banner_url: 'featured_image_url',
      virtual_url: 'virtual_link'
    }
    const update = {}
    for (const [k, v] of Object.entries(body)) {
      const col = aliases[k] || k
      if (allowed.has(col)) update[col] = v === '' ? null : v
    }
    update.updated_at = new Date().toISOString()

    const { data: updatedEvent, error: updateError } = await adminClient
      .from('events')
      .update(update)
      .eq('id', id)
      .select()
      .single()

    if (updateError) {
      console.error('Error updating event:', updateError)
      return Response.json({ error: updateError.message }, { status: 500 })
    }

    return Response.json({ event: updatedEvent })
  } catch (err) {
    console.error('Update event error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params

    // Get authenticated user
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()
    
    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const adminClient = createAdminClient()

    // Get event and user profile
    const [eventResult, profileResult] = await Promise.all([
      adminClient
        .from('events')
        .select('created_by, status')
        .eq('id', id)
        .single(),
      adminClient
        .from('user_profiles')
        .select('role')
        .eq('id', user.id)
        .single()
    ])

    const event = eventResult.data
    const profile = profileResult.data

    // Check authorization
    if (!['admin', 'super_admin'].includes(profile.role) && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Organizers can only delete draft events
    if (!['admin', 'super_admin'].includes(profile.role) && event.status !== 'draft') {
      return Response.json({ 
        error: 'Can only delete draft events. Please contact admin for published events.' 
      }, { status: 400 })
    }

    const { error: deleteError } = await adminClient
      .from('events')
      .delete()
      .eq('id', id)

    if (deleteError) {
      console.error('Error deleting event:', deleteError)
      return Response.json({ error: deleteError.message }, { status: 500 })
    }

    return Response.json({ success: true })
  } catch (err) {
    console.error('Delete event error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
