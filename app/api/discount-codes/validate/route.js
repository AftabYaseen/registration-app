import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { validateAndComputeDiscount } from '@/lib/discounts'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// POST /api/discount-codes/validate
// Body: { event_id, code, items: [{ ticket_type_id, quantity }] }
// Returns the computed discount preview without applying it.
export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const eventId = body.event_id
    const code = body.code
    const items = Array.isArray(body.items) ? body.items : []
    if (!eventId || !code) return Response.json({ error: 'Missing event_id or code' }, { status: 400 })
    if (items.length === 0) return Response.json({ error: 'No items provided' }, { status: 400 })

    const adminClient = createAdminClient()

    const ticketIds = [...new Set(items.map(i => i.ticket_type_id))]
    const { data: ticketTypes } = await adminClient
      .from('ticket_types')
      .select('id, event_id, name, price')
      .in('id', ticketIds)
      .eq('event_id', eventId)

    const ticketById = Object.fromEntries((ticketTypes || []).map(t => [t.id, t]))

    const result = await validateAndComputeDiscount({
      adminClient,
      eventId,
      code,
      items,
      ticketById
    })

    if (!result.valid) {
      return Response.json({ valid: false, error: result.error }, { status: 200 })
    }

    return Response.json({
      valid: true,
      code: result.codeRow.code,
      description: result.codeRow.description || null,
      discount_type: result.codeRow.discount_type,
      discount_value: result.codeRow.discount_value,
      amount: result.discount.amount,
      grand_subtotal: result.discount.grandSubtotal,
      final_total: result.discount.finalTotal
    })
  } catch (err) {
    console.error('Discount validate error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
