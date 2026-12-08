import { appUrlFrom, resolveCheckout } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request) {
  const checkoutId = new URL(request.url).searchParams.get('checkout') || ''
  const appUrl = appUrlFrom(request)
  if (!/^[0-9a-f-]{36}$/i.test(checkoutId)) return Response.redirect(`${appUrl}/admin/payment-test`)
  try {
    await resolveCheckout(checkoutId, null, { wait: true })
  } catch (err) {
    console.error('[payment-test return]', err instanceof Error ? err.message : 'failed')
  }
  return Response.redirect(`${appUrl}/admin/payment-test?checkout=${checkoutId}`)
}
