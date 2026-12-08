import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = createAdminClient()
    const { data: profile } = await admin
      .from('user_profiles')
      .select('organization_id, role')
      .eq('id', user.id)
      .single()
    if (!profile?.organization_id || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data: org } = await admin
      .from('organizations')
      .select('billing_source, subscription_end_date')
      .eq('id', profile.organization_id)
      .single()
    if (org?.billing_source !== 'authorize_net') {
      return Response.json({ error: 'There is no paid plan to cancel.' }, { status: 400 })
    }

    const { error } = await admin.from('organizations').update({
      cancel_at_period_end: true,
      updated_at: new Date().toISOString(),
    }).eq('id', profile.organization_id)
    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({
      canceled: true,
      endsAt: org.subscription_end_date,
    })
  } catch (err) {
    console.error('[billing cancel]', err instanceof Error ? err.message : 'failed')
    return Response.json({ error: 'Failed to cancel' }, { status: 500 })
  }
}
