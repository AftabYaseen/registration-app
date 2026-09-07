import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

// GET /api/events/[id]/waitlist
// Returns whether current user is on the waitlist for this event.
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: entry } = await adminClient
      .from('event_waitlist')
      .select('id, ticket_type_id, quantity, status, joined_at')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle()

    const { count } = await adminClient
      .from('event_waitlist')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .eq('status', 'waiting')

    return Response.json({ on_waitlist: !!entry, entry, total_waiting: count || 0 })
  } catch (err) {
    console.error('Waitlist GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/events/[id]/waitlist
// Join the waitlist. Body: { ticket_type_id?, quantity? }
export async function POST(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const ticketTypeId = body.ticket_type_id || null
    const quantity = Math.max(1, Number(body.quantity) || 1)

    const adminClient = createAdminClient()

    // Verify event exists and is active
    const { data: event } = await adminClient
      .from('events')
      .select('id, status, title')
      .eq('id', eventId)
      .single()

    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })
    if (!['published', 'registration_open'].includes(event.status)) {
      return Response.json({ error: 'Event is not accepting waitlist entries' }, { status: 400 })
    }

    // Upsert: if already on waitlist, update quantity
    const { data: entry, error: upsertErr } = await adminClient
      .from('event_waitlist')
      .upsert(
        { event_id: eventId, ticket_type_id: ticketTypeId, user_id: user.id, quantity, status: 'waiting', joined_at: new Date().toISOString() },
        { onConflict: 'event_id,ticket_type_id,user_id', ignoreDuplicates: false }
      )
      .select()
      .single()

    if (upsertErr) {
      console.error('Waitlist upsert error:', upsertErr)
      return Response.json({ error: upsertErr.message }, { status: 500 })
    }

    return Response.json({ joined: true, entry })
  } catch (err) {
    console.error('Waitlist POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/events/[id]/waitlist
// Leave the waitlist.
export async function DELETE(request, { params }) {
  try {
    const { id: eventId } = await params
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    await adminClient
      .from('event_waitlist')
      .delete()
      .eq('event_id', eventId)
      .eq('user_id', user.id)

    return Response.json({ left: true })
  } catch (err) {
    console.error('Waitlist DELETE error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
