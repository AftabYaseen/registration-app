import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/auth/roles'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// GET /api/events/[id]/addons — public, returns add-ons for an event
export async function GET(request, { params }) {
  try {
    const adminClient = createAdminClient()
    const { data: addons, error } = await adminClient
      .from('event_addons')
      .select('id, name, description, price, quantity_available, quantity_sold')
      .eq('event_id', params.id)
      .order('price')

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ addons: addons || [] })
  } catch (err) {
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/events/[id]/addons — organizer or admin creates an add-on
export async function POST(request, { params }) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles').select('role').eq('id', user.id).single()

    if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 })

    // Verify the caller owns this event (or is admin)
    if (!isAdmin(profile.role)) {
      const { data: event } = await adminClient
        .from('events').select('created_by').eq('id', params.id).single()
      if (!event || event.created_by !== user.id) {
        return Response.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    const body = await request.json().catch(() => ({}))
    if (!body.name) return Response.json({ error: 'name is required' }, { status: 400 })

    const { data: addon, error } = await adminClient
      .from('event_addons')
      .insert({
        event_id: params.id,
        name: body.name,
        description: body.description || null,
        price: parseFloat(body.price) || 0,
        quantity_available: body.quantity_available ? parseInt(body.quantity_available) : null,
        quantity_sold: 0
      })
      .select()
      .single()

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ addon }, { status: 201 })
  } catch (err) {
    console.error('Addon POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/events/[id]/addons?addon_id=... — remove an add-on
export async function DELETE(request, { params }) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles').select('role').eq('id', user.id).single()

    if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 })

    if (!isAdmin(profile.role)) {
      const { data: event } = await adminClient
        .from('events').select('created_by').eq('id', params.id).single()
      if (!event || event.created_by !== user.id) {
        return Response.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    const { searchParams } = new URL(request.url)
    const addonId = searchParams.get('addon_id')
    if (!addonId) return Response.json({ error: 'Missing addon_id' }, { status: 400 })

    const { error } = await adminClient
      .from('event_addons')
      .delete()
      .eq('id', addonId)
      .eq('event_id', params.id)

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ success: true })
  } catch (err) {
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
