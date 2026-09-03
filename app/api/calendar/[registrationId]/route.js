import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { generateICS } from '@/lib/calendar'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// GET /api/calendar/[registrationId]
// Returns an .ics file for the event attached to this registration.
// Only the registration owner can download it.
export async function GET(request, { params }) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return new Response('Unauthorized', { status: 401 })

    const adminClient = createAdminClient()

    const { data: reg } = await adminClient
      .from('registrations')
      .select('id, confirmation_code, event_id, user_id')
      .eq('id', params.registrationId)
      .single()

    if (!reg) return new Response('Not found', { status: 404 })
    if (reg.user_id !== user.id) return new Response('Forbidden', { status: 403 })

    const { data: event } = await adminClient
      .from('events')
      .select('id, title, short_description, description, start_date, end_date, is_virtual, virtual_platform, virtual_link, venue_name, venue_address, venue_city, venue_state, venue_country')
      .eq('id', reg.event_id)
      .single()

    if (!event) return new Response('Event not found', { status: 404 })

    const ics = generateICS({ event, registration: reg })
    const filename = `${(event.title || 'event').replace(/[^a-z0-9]/gi, '-').toLowerCase()}.ics`

    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('ICS route error:', err)
    return new Response('Internal server error', { status: 500 })
  }
}
