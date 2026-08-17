import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  )
}

const STAFF_ROLES = new Set(['admin', 'super_admin', 'organizer', 'staff'])

async function requireStaff() {
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (!user) return { error: 'Unauthorized', status: 401 }

  const adminClient = createAdminClient()
  const { data: profile } = await adminClient
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!profile || !STAFF_ROLES.has(profile.role)) {
    return { error: 'Forbidden — staff access required', status: 403 }
  }

  return { user, profile, adminClient }
}

// GET /api/checkin?code=ABC123 — look up registration without checking it in
export async function GET(request) {
  const guard = await requireStaff()
  if (guard.error) return Response.json({ error: guard.error }, { status: guard.status })

  const { searchParams } = new URL(request.url)
  const code = (searchParams.get('code') || '').trim()
  if (!code) return Response.json({ error: 'Missing code' }, { status: 400 })

  const reg = await findRegistration(guard.adminClient, code)
  if (!reg) return Response.json({ error: 'No registration found for that code' }, { status: 404 })

  return Response.json({ registration: reg })
}

// POST /api/checkin  { code: 'ABC123' } — mark registration as checked in
export async function POST(request) {
  const guard = await requireStaff()
  if (guard.error) return Response.json({ error: guard.error }, { status: guard.status })

  const body = await request.json().catch(() => ({}))
  const code = (body.code || '').trim()
  if (!code) return Response.json({ error: 'Missing code' }, { status: 400 })

  const reg = await findRegistration(guard.adminClient, code)
  if (!reg) return Response.json({ error: 'No registration found for that code' }, { status: 404 })

  if (reg.status === 'cancelled') {
    return Response.json({ error: 'This registration was cancelled' }, { status: 400 })
  }

  const wasAlreadyCheckedIn = !!reg.checked_in_at

  const { data: updated, error: updateError } = await guard.adminClient
    .from('registrations')
    .update({
      checked_in_at: new Date().toISOString(),
      checked_in_by: guard.user.id
    })
    .eq('id', reg.id)
    .select(`
      *,
      event:events(id, title, start_date, end_date, venue_name),
      ticket_type:ticket_types(id, name, price),
      attendee:user_profiles!registrations_user_id_fkey(id, first_name, last_name, email)
    `)
    .single()

  if (updateError) {
    console.error('Check-in update error:', updateError)
    return Response.json({ error: updateError.message }, { status: 500 })
  }

  return Response.json({
    registration: updated,
    already: wasAlreadyCheckedIn,
    message: wasAlreadyCheckedIn
      ? `Re-checked in ${updated.attendee?.first_name || 'attendee'} (was previously checked in)`
      : undefined
  })
}

// Lookup by confirmation_code first (canonical) and fall back to registration id
// so a QR encoding the row UUID still works.
async function findRegistration(adminClient, code) {
  const select = `
    *,
    event:events(id, title, start_date, end_date, venue_name),
    ticket_type:ticket_types(id, name, price),
    attendee:user_profiles!registrations_user_id_fkey(id, first_name, last_name, email)
  `

  const byCode = await adminClient
    .from('registrations')
    .select(select)
    .eq('confirmation_code', code)
    .maybeSingle()

  if (byCode.data) return byCode.data

  // UUID fallback
  if (/^[0-9a-f-]{32,36}$/i.test(code)) {
    const byId = await adminClient
      .from('registrations')
      .select(select)
      .eq('id', code)
      .maybeSingle()
    if (byId.data) return byId.data
  }

  return null
}
