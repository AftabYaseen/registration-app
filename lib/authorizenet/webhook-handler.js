import { createAdminClient } from '@/lib/supabase/admin'
import { transactionDetails, AnetError } from '@/lib/authorizenet/client'
import { isAppInvoice, isTestInvoice } from '@/lib/authorizenet/invoices'
import { recordLedger } from '@/lib/authorizenet/ledger'
import { resolveCheckout } from '@/lib/authorizenet/checkout'
import { reconcileRenewalByInvoice } from '@/lib/authorizenet/renewals'

const REFUND_STATUSES = new Set(['refundSettledSuccessfully', 'refundPendingSettlement'])

// Confirms one webhook payment with getTransactionDetails. Events whose invoice
// is not ROC- belong to another app on the shared merchant account and are ignored.
export async function handlePaymentNotification({ transId, eventType }) {
  let details
  try {
    details = await transactionDetails(transId)
  } catch (err) {
    if (err instanceof AnetError && !err.unknown && err.code !== 'network') {
      console.error('[authnet webhook] details:', err.code)
      return { ignored: true }
    }
    throw err
  }

  const invoice = (details.invoiceNumber || '').toUpperCase()
  const type = eventType || ''
  const isRefund = type.includes('refund') || REFUND_STATUSES.has(details.status)
  const isVoid = type.includes('void') || details.status === 'voided'

  if (invoice && !isAppInvoice(invoice)) return { ignored: true }
  if (!invoice && details.refTransId) {
    return recordReversalByOriginal(details, isRefund ? 'refund' : isVoid ? 'void' : 'payment')
  }
  if (!invoice) return { ignored: true }

  if (isTestInvoice(invoice)) {
    const admin = createAdminClient()
    const { data: checkout } = await admin.from('payment_checkouts').select('id').eq('invoice_number', invoice).maybeSingle()
    if (checkout) await resolveCheckout(checkout.id, details.transId)
    if (isVoid || isRefund) await recordReversal(details, isRefund ? 'refund' : 'void')
    return { ok: true, test: true }
  }

  if (isRefund || (isVoid && type.includes('void'))) {
    await recordReversal(details, isRefund ? 'refund' : 'void')
  }

  const admin = createAdminClient()
  const { data: checkout } = await admin.from('payment_checkouts').select('id, purpose, status').eq('invoice_number', invoice).maybeSingle()
  if (checkout && checkout.status !== 'captured') {
    await resolveCheckout(checkout.id, details.transId)
    return { ok: true, checkout: checkout.purpose }
  }
  if (checkout && isVoid && checkout.purpose === 'ticket') {
    await markTicketVoided(checkout.id, details)
    return { ok: true, voided: true }
  }

  const renewed = await reconcileRenewalByInvoice(invoice, details)
  if (renewed) return { ok: true, renewal: true }
  return { ignored: true }
}

async function recordReversal(details, kind) {
  const admin = createAdminClient()
  const { data: original } = details.refTransId
    ? await admin.from('payments').select('id, registration_id, organization_id, metadata').eq('processor_transaction_id', details.refTransId).maybeSingle()
    : { data: null }
  const transId = kind === 'void'
    ? `${details.transId}:void`
    : (details.transId !== details.refTransId ? details.transId : `${details.transId}:refund`)
  await recordLedger(admin, {
    transId,
    registrationId: original?.registration_id || null,
    organizationId: original?.organization_id || null,
    amountCents: details.settleAmountCents || details.authAmountCents,
    status: kind === 'refund' ? 'refunded' : 'voided',
    invoiceNumber: details.invoiceNumber,
    description: details.description || `ROC ${kind}`,
    kind,
    metadata: { auth_trans_id: details.refTransId || details.transId, transaction_status: details.status },
  })
  const registrationIds = original?.metadata?.registration_ids
  if (Array.isArray(registrationIds) && registrationIds.length && kind === 'refund') {
    await admin.from('registrations').update({
      payment_status: 'refunded',
      updated_at: new Date().toISOString(),
    }).in('id', registrationIds)
  }
}

async function recordReversalByOriginal(details, kind) {
  const admin = createAdminClient()
  const { data: original } = await admin
    .from('payments')
    .select('id, invoice_number')
    .eq('processor_transaction_id', details.refTransId)
    .maybeSingle()
  if (!original || !(original.invoice_number || '').toUpperCase().startsWith('ROC-')) return { ignored: true }
  await recordReversal(details, kind === 'refund' ? 'refund' : 'void')
  return { ok: true, reversal: true }
}

async function markTicketVoided(checkoutId, details) {
  const admin = createAdminClient()
  const { data: checkout } = await admin.from('payment_checkouts').select('*').eq('id', checkoutId).maybeSingle()
  if (!checkout || checkout.purpose !== 'ticket') return
  // A void of a duplicate charge must not un-pay tickets confirmed by another transaction.
  if (checkout.outcome === 'duplicate') return
  if (checkout.anet_trans_id && checkout.anet_trans_id !== details.transId && checkout.anet_trans_id !== details.refTransId) return
  if (details.status !== 'voided') return
  const ids = checkout.registration_ids || []
  if (ids.length) {
    await admin.from('registrations').update({
      status: 'pending',
      payment_status: 'pending_payment',
      updated_at: new Date().toISOString(),
    }).in('id', ids).eq('payment_status', 'paid').eq('authnet_invoice_num', checkout.invoice_number)
  }
}

export async function readWebhook(request) {
  const raw = await request.text()
  let notification
  try {
    notification = JSON.parse(raw)
  } catch {
    notification = null
  }
  return { raw, notification }
}
