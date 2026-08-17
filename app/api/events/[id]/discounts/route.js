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

// GET /api/events/[id]/discounts — list codes for an event
export async function GET(request, { params }) {
  const { id } = await params
  const guard = await requireOwnerOrAdmin(id)
  if (guard.error) return Response.json({ error: guard.error }, { status: guard.status })

  const { data, error } = await guard.adminClient
    .from('discount_codes')
    .select('*')
    .eq('event_id', id)
    .order('created_at', { ascending: false })

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }
  return Response.json({ discount_codes: data || [] })
}

// POST /api/events/[id]/discounts — create a code
export async function POST(request, { params }) {
  const { id } = await params
  const guard = await requireOwnerOrAdmin(id)
  if (guard.error) return Response.json({ error: guard.error }, { status: guard.status })

  const body = await request.json().catch(() => ({}))
  const code = (body.code || '').trim().toUpperCase()
  if (!code) return Response.json({ error: 'Code is required' }, { status: 400 })

  const discountType = body.discount_type === 'fixed_amount' ? 'fixed_amount' : 'percentage'
  const discountValue = Number(body.discount_value)
  if (!isFinite(discountValue) || discountValue <= 0) {
    return Response.json({ error: 'discount_value must be > 0' }, { status: 400 })
  }
  if (discountType === 'percentage' && discountValue > 100) {
    return Response.json({ error: 'Percentage discount cannot exceed 100' }, { status: 400 })
  }

  const insert = {
    event_id: id,
    code,
    description: (body.description || '').trim() || null,
    discount_type: discountType,
    discount_value: discountValue,
    min_order_amount: body.min_order_amount != null && body.min_order_amount !== '' ? Number(body.min_order_amount) : null,
    max_discount_amount: body.max_discount_amount != null && body.max_discount_amount !== '' ? Number(body.max_discount_amount) : null,
    max_uses: body.max_uses != null && body.max_uses !== '' ? parseInt(body.max_uses) : null,
    current_uses: 0,
    valid_from: body.valid_from || null,
    valid_until: body.valid_until || null,
    applicable_ticket_types: Array.isArray(body.applicable_ticket_types) && body.applicable_ticket_types.length > 0
      ? body.applicable_ticket_types
      : null,
    is_active: body.is_active !== false,
    created_by: guard.user.id
  }

  const { data, error } = await guard.adminClient
    .from('discount_codes')
    .insert(insert)
    .select()
    .single()

  if (error) {
    // 23505 = unique violation (code already exists for this event)
    if (error.code === '23505') {
      return Response.json({ error: 'A code with this name already exists for this event' }, { status: 409 })
    }
    return Response.json({ error: error.message }, { status: 500 })
  }
  return Response.json({ discount_code: data }, { status: 201 })
}
