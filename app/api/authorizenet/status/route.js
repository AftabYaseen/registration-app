import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export async function GET() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = createAdminClient()

    const { data: profile } = await admin
      .from('user_profiles')
      .select('role, organization_id')
      .eq('id', user.id)
      .single()

    if (!profile?.organization_id) {
      return Response.json({ connected: false })
    }

    const { data: org } = await admin
      .from('organizations')
      .select('payment_processor, authnet_api_login_id, authnet_transaction_key')
      .eq('id', profile.organization_id)
      .single()

    if (!org || org.payment_processor !== 'authorizenet' || !org.authnet_api_login_id) {
      return Response.json({ connected: false })
    }

    return Response.json({
      connected: true,
      // Don't expose full credentials — just show masked version
      api_login_id_masked: org.authnet_api_login_id.slice(0, 3) + '***' + org.authnet_api_login_id.slice(-2)
    })
  } catch (err) {
    console.error('Authorize.net status error:', err)
    return Response.json({ connected: false })
  }
}
