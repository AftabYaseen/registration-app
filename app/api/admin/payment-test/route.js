import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { anetConfigured, anetIsProduction } from '@/lib/authorizenet/client'
import { appUrlFrom, startTestCheckout } from '@/lib/authorizenet/checkout'
import { TEST_DESCRIPTION, TEST_HOURLY_LIMIT } from '@/lib/authorizenet/invoices'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

async function requireAdmin() {
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (!user) return { error: Response.json({ error: 'Unauthorized' }, { status: 401 }) }
  const admin = createAdminClient()
  const { data: profile } = await admin.from('user_profiles').select('role').eq('id', user.id).single()
  if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
    return { error: Response.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user, admin }
}

export async function GET() {
  const auth = await requireAdmin()
  if (auth.error) return auth.error
  const { data, error } = await auth.admin
    .from('payment_tests')
    .select('id, amount_cents, invoice_number, description, status, authnet_transaction_id, response_code, response_message, transaction_status, voided_at, created_at, admin_id')
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({
    configured: anetConfigured(),
    environment: anetIsProduction() ? 'production' : 'sandbox',
    description: TEST_DESCRIPTION,
    hourlyLimit: TEST_HOURLY_LIMIT,
    tests: data || [],
  })
}

export async function POST(request) {
  const auth = await requireAdmin()
  if (auth.error) return auth.error
  const result = await startTestCheckout({ adminId: auth.user.id, appUrl: appUrlFrom(request) })
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status })
  return Response.json({ token: result.token, url: result.url, checkout_id: result.checkoutId })
}
