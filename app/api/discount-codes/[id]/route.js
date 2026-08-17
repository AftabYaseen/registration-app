import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

async function guard(discountId) {
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (!user) return { error: 'Unauthorized', status: 401 }

  const adminClient = createAdminClient()
  const [{ data: code }, { data: profile }] = await Promise.all([
    adminClient.from('discount_codes').select('id, event_id').eq('id', discountId).single(),
    adminClient.from('user_profiles').select('role').eq('id', user.id).single()
  ])
  if (!code) return { error: 'Not found', status: 404 }

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin'
  if (!isAdmin) {
    const { data: event } = await adminClient
      .from('events')
      .select('created_by')
      .eq('id', code.event_id)
      .single()
    if (!event || event.created_by !== user.id) {
      return { error: 'Forbidden', status: 403 }
    }
  }
  return { user, adminClient, code }
}

const EDITABLE = new Set([
  'description',
  'discount_value',
  'min_order_amount',
  'max_discount_amount',
  'max_uses',
  'valid_from',
  'valid_until',
  'applicable_ticket_types',
  'is_active'
])

export async function PATCH(request, { params }) {
  const { id } = await params
  const g = await guard(id)
  if (g.error) return Response.json({ error: g.error }, { status: g.status })

  const body = await request.json().catch(() => ({}))
  const update = {}
  for (const [k, v] of Object.entries(body)) {
    if (EDITABLE.has(k)) update[k] = v === '' ? null : v
  }
  update.updated_at = new Date().toISOString()

  const { data, error } = await g.adminClient
    .from('discount_codes')
    .update(update)
    .eq('id', id)
    .select()
    .single()

  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ discount_code: data })
}

export async function DELETE(request, { params }) {
  const { id } = await params
  const g = await guard(id)
  if (g.error) return Response.json({ error: g.error }, { status: g.status })

  const { error } = await g.adminClient
    .from('discount_codes')
    .delete()
    .eq('id', id)

  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}
