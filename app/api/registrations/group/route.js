import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'

function generateConfirmationCode() {
  return Math.random().toString(36).substring(2, 11).toUpperCase()
}

// POST /api/registrations/group
// body: {
//   event_id: string,
//   ticket_type_id: string,
//   attendees: [{ name: string, email: string, dietary_restrictions?: string[] }]
// }
// Creates one registration row per attendee. The purchaser (auth user) is the
// `user_id` for all rows. Attendee details are stored in custom_field_responses.
export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user }, error: authError } = await serverClient.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const { event_id: eventId, ticket_type_id: ticketTypeId, attendees } = body

    if (!eventId) return NextResponse.json({ error: 'Missing event_id' }, { status: 400 })
    if (!ticketTypeId) return NextResponse.json({ error: 'Missing ticket_type_id' }, { status: 400 })
    if (!Array.isArray(attendees) || attendees.length === 0) {
      return NextResponse.json({ error: 'At least one attendee required' }, { status: 400 })
    }
    if (attendees.length > 50) {
      return NextResponse.json({ error: 'Maximum 50 attendees per group registration' }, { status: 400 })
    }

    for (const a of attendees) {
      if (!a.name?.trim()) return NextResponse.json({ error: 'Each attendee must have a name' }, { status: 400 })
      if (!a.email?.trim() || !a.email.includes('@')) {
        return NextResponse.json({ error: `Invalid email for attendee: ${a.name}` }, { status: 400 })
      }
    }

    const adminClient = createAdminClient()

    // 1. Validate event
    const { data: event, error: eventError } = await adminClient
      .from('events')
      .select('id, status, max_attendees, registration_start_date, registration_end_date')
      .eq('id', eventId)
      .single()

    if (eventError || !event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    if (!['published', 'registration_open'].includes(event.status)) {
      return NextResponse.json({ error: 'Registration is not open for this event' }, { status: 400 })
    }
    const now = new Date()
    if (event.registration_start_date && new Date(event.registration_start_date) > now) {
      return NextResponse.json({ error: 'Registration has not opened yet' }, { status: 400 })
    }
    if (event.registration_end_date && new Date(event.registration_end_date) < now) {
      return NextResponse.json({ error: 'Registration has closed' }, { status: 400 })
    }

    // 2. Validate ticket type
    const { data: tt, error: ttError } = await adminClient
      .from('ticket_types')
      .select('id, event_id, name, price, quantity_available, quantity_sold, is_active')
      .eq('id', ticketTypeId)
      .single()

    if (ttError || !tt) return NextResponse.json({ error: 'Ticket type not found' }, { status: 404 })
    if (tt.event_id !== eventId) return NextResponse.json({ error: 'Ticket type does not belong to this event' }, { status: 400 })
    if (tt.is_active === false) return NextResponse.json({ error: `Ticket "${tt.name}" is no longer available` }, { status: 400 })

    const qty = attendees.length
    if (tt.quantity_available != null) {
      const remaining = tt.quantity_available - (tt.quantity_sold || 0)
      if (qty > remaining) {
        return NextResponse.json({ error: `Only ${remaining} ticket(s) left for "${tt.name}"` }, { status: 400 })
      }
    }

    // 3. Check event-level capacity
    if (event.max_attendees != null) {
      const { count: existingCount } = await adminClient
        .from('registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', eventId)
        .neq('status', 'cancelled')
      if ((existingCount || 0) + qty > event.max_attendees) {
        const rem = Math.max(0, event.max_attendees - (existingCount || 0))
        return NextResponse.json({
          error: rem > 0 ? `Only ${rem} seat(s) left` : 'This event is fully booked'
        }, { status: 400 })
      }
    }

    // 4. Claim seats (optimistic lock)
    const currentSold = tt.quantity_sold || 0
    const { data: claimed, error: claimError } = await adminClient
      .from('ticket_types')
      .update({ quantity_sold: currentSold + qty })
      .eq('id', ticketTypeId)
      .eq('quantity_sold', currentSold)
      .select('id')

    if (claimError || !claimed?.length) {
      return NextResponse.json({ error: 'Tickets just sold out — please refresh and try again' }, { status: 409 })
    }

    // 5. Insert one registration per attendee
    const pricePerTicket = Number(tt.price) || 0
    const rows = attendees.map(a => ({
      event_id: eventId,
      user_id: user.id,
      ticket_type_id: ticketTypeId,
      quantity: 1,
      total_amount: pricePerTicket,
      status: pricePerTicket > 0 ? 'pending' : 'confirmed',
      payment_status: pricePerTicket > 0 ? 'pending_payment' : 'free',
      confirmation_code: generateConfirmationCode(),
      custom_field_responses: {
        group_attendee: true,
        attendee_name: a.name.trim(),
        attendee_email: a.email.trim().toLowerCase(),
        dietary_restrictions: Array.isArray(a.dietary_restrictions) ? a.dietary_restrictions : [],
      }
    }))

    const { data: created, error: insertError } = await adminClient
      .from('registrations')
      .insert(rows)
      .select()

    if (insertError) {
      // Rollback seat claim
      await adminClient
        .from('ticket_types')
        .update({ quantity_sold: currentSold })
        .eq('id', ticketTypeId)
        .eq('quantity_sold', currentSold + qty)
      return NextResponse.json({ error: insertError.message }, { status: 500 })
    }

    return NextResponse.json({
      registrations: created,
      requires_payment: pricePerTicket > 0,
      count: created?.length ?? qty,
    }, { status: 201 })
  } catch (err) {
    console.error('[group-registration]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
