import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { anetConfigured, ensureCustomerProfile, hostedProfileToken, hostedProfileUrl } from '@/lib/authorizenet/client'
import { appUrlFrom } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    if (!anetConfigured()) return Response.json({ error: 'Payments are temporarily unavailable.' }, { status: 503 })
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

    const { data: org } = await admin
      .from('organizations')
      .select('id, name, anet_customer_profile_id, billing_source')
      .eq('id', profile.organization_id)
      .single()
    if (!org || org.billing_source !== 'authorize_net') {
      return Response.json({ error: 'Start a plan before updating the card.' }, { status: 400 })
    }

    let profileId = org.anet_customer_profile_id
    if (!profileId) {
      profileId = await ensureCustomerProfile(
        org.id.replace(/-/g, '').slice(0, 20),
        profile.email || user.email,
        `ROC: ${org.name || 'Organization'}`.slice(0, 255),
      )
      await admin.from('organizations').update({ anet_customer_profile_id: profileId }).eq('id', org.id)
    }

    const appUrl = appUrlFrom(request)
    const token = await hostedProfileToken(profileId, `${appUrl}/api/billing/card/return`)
    return Response.json({ token, url: hostedProfileUrl() })
  } catch (err) {
    console.error('[billing card]', err instanceof Error ? err.message : 'failed')
    return Response.json({ error: 'Could not open the card page' }, { status: 500 })
  }
}
