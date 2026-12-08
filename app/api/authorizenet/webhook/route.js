import { POST as receiveWebhook } from '@/app/api/webhooks/authnet/route'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export function POST(request) {
  return receiveWebhook(request)
}

// The old handler marked registrations paid from a return-url query string.
// Payment is confirmed only after getTransactionDetails, on the return route.
export function GET() {
  return Response.json({ error: 'Authorize.net notifications must be POSTed to this URL.' }, { status: 405 })
}
