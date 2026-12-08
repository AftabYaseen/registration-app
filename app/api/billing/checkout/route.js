import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { appUrlFrom, startPlanCheckout } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

async function resolveBuyer(body) {
  const admin = createAdminClient()
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (user?.id) {
    const { data: profile } = await admin
      .from('user_profiles')
      .select('organization_id, email, role')
      .eq('id', user.id)
      .single()
    return {
      userId: user.id,
      organizationId: profile?.organization_id || null,
      email: profile?.email || user.email || null,
    }
  }

  if (!body.userId || !body.organizationId) return null
  const { data: org } = await admin
    .from('organizations')
    .select('id, created_by')
    .eq('id', body.organizationId)
    .single()
  if (!org || org.created_by !== body.userId) return null
  const { data: authData } = await admin.auth.admin.getUserById(body.userId)
  const createdAt = new Date(authData?.user?.created_at || 0).getTime()
  if (!authData?.user || Date.now() - createdAt > 30 * 60 * 1000) return null
  return {
    userId: body.userId,
    organizationId: body.organizationId,
    email: body.email || authData.user.email || null,
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const buyer = await resolveBuyer(body)
    if (!buyer?.organizationId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const result = await startPlanCheckout({
      organizationId: buyer.organizationId,
      userId: buyer.userId,
      email: buyer.email,
      packageId: body.packageId,
      appUrl: appUrlFrom(request),
      returnTo: body.returnTo === 'billing' ? 'billing' : 'signup',
    })
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status })
    if (result.changed) return Response.json({ changed: true, plan: result.plan })
    return Response.json({ token: result.token, url: result.url, checkout_id: result.checkoutId })
  } catch (err) {
    console.error('[billing checkout]', err instanceof Error ? err.message : 'failed')
    return Response.json({ error: 'Failed to start plan checkout' }, { status: 500 })
  }
}
