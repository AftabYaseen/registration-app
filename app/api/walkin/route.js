import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

const STAFF_ROLES = ['admin', 'super_admin', 'organizer', 'staff']

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

function generateConfirmationCode() {
  return Math.random().toString(36).substring(2, 11).toUpperCase()
}

// GET /api/walkin?event_id=... — list events and their ticket types for walk-in staff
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

    if (!profile || !STAFF_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const eventId = searchParams.get('event_id')

    if (eventId) {
      const { data: ticketTypes } = await adminClient
        .from('ticket_types')
        .select('id, name, price, quantity_available, quantity_sold')
        .eq('event_id', eventId)
        .eq('is_active', true)
        .order('price')
      return Response.json({ ticket_types: ticketTypes || [] })
    }

    const { data: events } = await adminClient
      .from('events')
      .select('id, title, start_date, end_date, status')
      .in('status', ['published', 'registration_open'])
      .gte('end_date', new Date().toISOString())
      .order('start_date')
      .limit(50)

    return Response.json({ events: events || [] })
  } catch (err) {
    console.error('Walk-in GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/walkin — create a walk-in registration on behalf of an attendee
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

    if (!profile || !STAFF_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const { event_id, ticket_type_id, first_name, last_name, email, notes } = body

    if (!event_id) return Response.json({ error: 'Missing event_id' }, { status: 400 })
    if (!ticket_type_id) return Response.json({ error: 'Missing ticket_type_id' }, { status: 400 })
    if (!email) return Response.json({ error: 'Missing email' }, { status: 400 })

    // Verify the event exists and is open
    const { data: event } = await adminClient
      .from('events')
      .select('id, title, status, max_attendees')
      .eq('id', event_id)
      .single()

    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })

    // Verify the ticket type belongs to the event
    const { data: ticketType } = await adminClient
      .from('ticket_types')
      .select('id, name, price, quantity_available, quantity_sold')
      .eq('id', ticket_type_id)
      .eq('event_id', event_id)
      .single()

    if (!ticketType) return Response.json({ error: 'Ticket type not found' }, { status: 404 })

    // Check capacity
    if (ticketType.quantity_available !== null) {
      const remaining = ticketType.quantity_available - (ticketType.quantity_sold || 0)
      if (remaining <= 0) return Response.json({ error: 'Ticket type is sold out' }, { status: 400 })
    }

    // Find or create a user account for the walk-in attendee
    let attendeeUserId = null
    const { data: existingUsers } = await adminClient.auth.admin.listUsers({ perPage: 1000 })
    const existingUser = existingUsers?.users?.find(u => u.email?.toLowerCase() === email.toLowerCase())

    if (existingUser) {
      attendeeUserId = existingUser.id
    } else {
      // Create a minimal account for the walk-in attendee
      const { data: newUser, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { first_name: first_name || '', last_name: last_name || '' }
      })
      if (createErr) return Response.json({ error: `Failed to create attendee account: ${createErr.message}` }, { status: 500 })
      attendeeUserId = newUser.user.id

      // Create their profile
      await adminClient.from('user_profiles').upsert({
        id: attendeeUserId,
        role: 'attendee',
        first_name: first_name || '',
        last_name: last_name || ''
      })
    }

    // Generate a unique confirmation code
    let confirmationCode = generateConfirmationCode()
    let attempts = 0
    while (attempts < 5) {
      const { data: existing } = await adminClient
        .from('registrations')
        .select('id')
        .eq('confirmation_code', confirmationCode)
        .maybeSingle()
      if (!existing) break
      confirmationCode = generateConfirmationCode()
      attempts++
    }

    // Create the registration
    const { data: registration, error: regError } = await adminClient
      .from('registrations')
      .insert({
        user_id: attendeeUserId,
        event_id,
        ticket_type_id,
        quantity: 1,
        total_amount: ticketType.price,
        status: 'confirmed',
        confirmation_code: confirmationCode,
        attendee_info: {
          special_requirements: notes || null,
          walk_in: true,
          registered_by: user.id
        },
        checked_in_at: new Date().toISOString()
      })
      .select()
      .single()

    if (regError) {
      console.error('Walk-in registration error:', regError)
      return Response.json({ error: regError.message }, { status: 500 })
    }

    // Increment quantity_sold
    await adminClient
      .from('ticket_types')
      .update({ quantity_sold: (ticketType.quantity_sold || 0) + 1 })
      .eq('id', ticket_type_id)

    return Response.json({
      registration,
      confirmation_code: confirmationCode,
      attendee_name: `${first_name || ''} ${last_name || ''}`.trim() || email,
      event_title: event.title
    }, { status: 201 })
  } catch (err) {
    console.error('Walk-in POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
