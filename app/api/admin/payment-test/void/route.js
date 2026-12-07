import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { voidRecordedTest } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    const admin = createAdminClient()
    const { data: profile } = await admin.from('user_profiles').select('role').eq('id', user.id).single()
    if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    const body = await request.json().catch(() => ({}))
    const result = await voidRecordedTest(body.id)
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status || 400 })
    return Response.json({ message: result.message })
  } catch (err) {
    console.error('[payment-test void]', err instanceof Error ? err.message : 'failed')
    return Response.json({ error: 'Could not void the test charge' }, { status: 500 })
  }
}
