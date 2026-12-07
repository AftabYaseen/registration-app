import { webhookSignatureValid } from '@/lib/authorizenet/client'
import { handlePaymentNotification } from '@/lib/authorizenet/webhook-handler'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const PAYMENT_EVENTS = new Set([
  'net.authorize.payment.authcapture.created',
  'net.authorize.payment.authorization.created',
  'net.authorize.payment.capture.created',
  'net.authorize.payment.priorAuthCapture.created',
  'net.authorize.payment.void.created',
  'net.authorize.payment.refund.created',
  'net.authorize.payment.fraud.approved',
  'net.authorize.payment.fraud.declined',
])

export async function POST(request) {
  const raw = await request.text()
  if (!webhookSignatureValid(raw, request.headers.get('x-anet-signature'))) {
    console.warn('[authnet webhook] rejected: bad or missing signature')
    return Response.json({ error: 'invalid signature' }, { status: 401 })
  }

  let notification
  try {
    notification = JSON.parse(raw)
  } catch {
    return Response.json({ error: 'invalid json' }, { status: 400 })
  }

  const eventType = notification?.eventType || ''
  if (!PAYMENT_EVENTS.has(eventType)) {
    return Response.json({ ok: true, ignored: true })
  }

  const transId = notification?.payload?.id != null ? String(notification.payload.id) : ''
  const invoiceHint = notification?.payload?.invoiceNumber
  if (typeof invoiceHint === 'string' && invoiceHint && !invoiceHint.toUpperCase().startsWith('ROC-')) {
    return Response.json({ ok: true, ignored: true })
  }
  if (!/^\d{1,20}$/.test(transId)) return Response.json({ ok: true, ignored: true })

  try {
    const result = await handlePaymentNotification({ transId, eventType })
    return Response.json({ ok: true, ...result })
  } catch (err) {
    console.error('[authnet webhook]', err instanceof Error ? err.message : 'failed')
    return Response.json({ error: 'processing failed' }, { status: 500 })
  }
}
