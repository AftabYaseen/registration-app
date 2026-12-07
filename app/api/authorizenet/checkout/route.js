import { createClient as createServerClient } from '@/lib/supabase/server'
import { appUrlFrom, startTicketCheckout } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const result = await startTicketCheckout({
      registrationIds: body.registration_ids,
      userId: user.id,
      email: user.email,
      appUrl: appUrlFrom(request),
    })
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status })
    return Response.json({ token: result.token, url: result.url, checkout_id: result.checkoutId })
  } catch (err) {
    console.error('[authnet checkout]', err instanceof Error ? err.message : 'failed')
    return Response.json({ error: 'Failed to create checkout' }, { status: 500 })
  }
}
