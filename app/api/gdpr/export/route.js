import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// GET /api/gdpr/export — download all personal data for the current user
export async function GET() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()

    const [{ data: profile }, { data: registrations }] = await Promise.all([
      adminClient.from('user_profiles').select('*').eq('id', user.id).single(),
      adminClient
        .from('registrations')
        .select(`
          id, event_id, ticket_type_id, quantity, total_amount, status,
          confirmation_code, attendee_info, checked_in_at, created_at,
          events ( id, title, start_date, end_date, venue_name, venue_city, venue_state ),
          ticket_types ( id, name, price )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
    ])

    const exportData = {
      exported_at: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        email_confirmed_at: user.email_confirmed_at,
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at
      },
      profile: profile || null,
      registrations: registrations || []
    }

    const json = JSON.stringify(exportData, null, 2)

    return new Response(json, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="my-data-${new Date().toISOString().slice(0, 10)}.json"`
      }
    })
  } catch (err) {
    console.error('GDPR export error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
