import { appUrlFrom, destinationFor, resolveCheckout } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request) {
  const checkoutId = new URL(request.url).searchParams.get('checkout') || ''
  const appUrl = appUrlFrom(request)
  if (!/^[0-9a-f-]{36}$/i.test(checkoutId)) {
    return Response.redirect(`${appUrl}/dashboard`)
  }
  try {
    const result = await resolveCheckout(checkoutId, null, { wait: true })
    const destination = await destinationFor(checkoutId, result)
    return Response.redirect(destination || `${appUrl}/dashboard`)
  } catch (err) {
    console.error('[authnet return]', err instanceof Error ? err.message : 'failed')
    return Response.redirect(`${appUrl}/dashboard?payment=error`)
  }
}
