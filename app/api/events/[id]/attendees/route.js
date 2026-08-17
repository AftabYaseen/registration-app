import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

async function requireOwnerOrAdmin(eventId) {
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (!user) return { error: 'Unauthorized', status: 401 }

  const adminClient = createAdminClient()
  const [{ data: profile }, { data: event }] = await Promise.all([
    adminClient.from('user_profiles').select('role').eq('id', user.id).single(),
    adminClient.from('events').select('id, created_by').eq('id', eventId).single()
  ])

  if (!event) return { error: 'Event not found', status: 404 }
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin'
  if (!isAdmin && event.created_by !== user.id) {
    return { error: 'Forbidden', status: 403 }
  }

  return { user, adminClient }
}

// GET /api/events/[id]/attendees — list registrations for an event
export async function GET(request, { params }) {
  const { id } = await params
  const guard = await requireOwnerOrAdmin(id)
  if (guard.error) return Response.json({ error: guard.error }, { status: guard.status })

  // Fetch event title for the page header
  const { data: event } = await guard.adminClient
    .from('events')
    .select('id, title, start_date, status')
    .eq('id', id)
    .single()

  const { data, error } = await guard.adminClient
    .from('registrations')
    .select(`
      id,
      status,
      checked_in,
      checked_in_at,
      confirmation_code,
      created_at,
      user_profiles ( first_name, last_name, email ),
      ticket_types ( name )
    `)
    .eq('event_id', id)
    .order('created_at', { ascending: false })

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  // Flatten nested joins so the frontend gets a simple flat object per row
  const registrations = (data || []).map(r => ({
    id: r.id,
    status: r.status,
    checked_in: r.checked_in,
    checked_in_at: r.checked_in_at,
    confirmation_code: r.confirmation_code,
    created_at: r.created_at,
    first_name: r.user_profiles?.first_name || '',
    last_name: r.user_profiles?.last_name || '',
    email: r.user_profiles?.email || '',
    ticket_type_name: r.ticket_types?.name || null
  }))

  return Response.json({ event, registrations, count: registrations.length })
}
