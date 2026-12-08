import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { startSlotCheckout } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = createAdminClient()
    const { data: profile } = await admin
      .from('user_profiles')
      .select('organization_id, email, role')
      .eq('id', user.id)
      .single()
    if (!profile?.organization_id || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const result = await startSlotCheckout({
      organizationId: profile.organization_id,
      userId: user.id,
      email: profile.email || user.email,
    })
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status })
    return Response.json({ added: true, charged: result.charged })
  } catch (err) {
    console.error('[billing slot]', err instanceof Error ? err.message : 'failed')
    return Response.json({ error: 'Failed to add an event slot' }, { status: 500 })
  }
}
