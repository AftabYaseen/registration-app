import { createAdminClient } from '@/lib/supabase/admin'
import { monthlyAmountCents, planLimits, getPackageById } from '@/lib/stripe/packages'
import { AnetError, chargeProfile, transactionDetails } from '@/lib/authorizenet/client'
import { newInvoice } from '@/lib/authorizenet/invoices'
import { recordLedger } from '@/lib/authorizenet/ledger'
import { addMonths } from '@/lib/authorizenet/checkout'

const DAY_MS = 24 * 60 * 60 * 1000
const RETRY_DAYS = [0, 1, 3, 7]
const CAPTURED = new Set(['capturedPendingSettlement', 'settledSuccessfully'])
const REVIEW = new Set(['FDSPendingReview', 'FDSAuthorizedPendingReview', 'underReview', 'approvedReview'])

// Charges saved cards for orgs that finished Accept Hosted plan checkout.
// Organizations still on subscription_plan=free, or with no billing_source, are never charged.
export async function runRenewals(now = Date.now()) {
  const admin = createAdminClient()
  const report = {}
  const bump = (key) => { report[key] = (report[key] || 0) + 1 }

  const { data: ending, error: endingError } = await admin
    .from('organizations')
    .select('id, subscription_end_date')
    .eq('billing_source', 'authorize_net')
    .eq('cancel_at_period_end', true)
    .in('subscription_status', ['trialing', 'active', 'past_due'])
    .lte('subscription_end_date', new Date(now).toISOString())
    .limit(100)
  if (endingError) console.error('[renewals] cancel list failed:', endingError.message)
  for (const org of ending || []) {
    await admin.from('organizations').update({
      subscription_status: 'canceled',
      updated_at: new Date().toISOString(),
    }).eq('id', org.id).eq('cancel_at_period_end', true)
    bump('canceled')
  }

  const { data: orgs, error } = await admin
    .from('organizations')
    .select('id, name, subscription_plan, subscription_status, subscription_end_date, purchased_event_slots, anet_customer_profile_id, anet_payment_profile_id, card_last4, past_due_since, cancel_at_period_end')
    .eq('billing_source', 'authorize_net')
    .eq('cancel_at_period_end', false)
    .in('subscription_status', ['trialing', 'active', 'past_due'])
    .neq('subscription_plan', 'free')
    .not('anet_payment_profile_id', 'is', null)
    .lte('subscription_end_date', new Date(now).toISOString())
    .limit(100)
  if (error) throw new Error(`renewals: could not read organizations (${error.message})`)

  for (const org of orgs || []) {
    try {
      bump(await renewOne(admin, org, now))
    } catch (err) {
      bump('error')
      console.error('[renewals] org failed:', err instanceof Error ? err.message : 'error')
    }
  }
  return report
}

async function renewOne(admin, org, now) {
  const periodEnd = org.subscription_end_date
  if (!periodEnd) return 'not_due'
  const end = new Date(periodEnd).getTime()
  if (now < end) return 'not_due'

  const { data: attempts } = await admin
    .from('plan_renewal_attempts')
    .select('*')
    .eq('organization_id', org.id)
    .eq('period_end', periodEnd)

  for (const attempt of attempts || []) {
    if (attempt.status === 'pending' || attempt.status === 'unknown' || attempt.status === 'held') {
      const settled = await reconcileAttempt(admin, org, attempt)
      if (settled === 'paid') return 'reconciled_paid'
      if (settled === 'held') return 'waiting_review'
      if (settled === 'unknown') return 'waiting_unknown'
    }
  }

  const { data: fresh } = await admin
    .from('plan_renewal_attempts')
    .select('*')
    .eq('organization_id', org.id)
    .eq('period_end', periodEnd)
  if (fresh?.some((attempt) => attempt.status === 'paid')) return 'already_paid'

  const daysLate = Math.max(0, Math.floor((now - end) / DAY_MS))
  const due = RETRY_DAYS.filter((day) => day <= daysLate).at(-1)
  if (due == null) return 'not_due'
  if (fresh?.some((attempt) => attempt.attempt_day === due)) return 'already_attempted'

  const amountCents = monthlyAmountCents(org.subscription_plan, org.purchased_event_slots || 0)
  if (!amountCents) return 'no_plan'
  const pkg = getPackageById(org.subscription_plan)
  const invoice = newInvoice('renewal')
  const { data: attempt, error } = await admin.from('plan_renewal_attempts').insert({
    organization_id: org.id,
    period_end: periodEnd,
    attempt_day: due,
    invoice_number: invoice,
    amount_cents: amountCents,
    plan_id: org.subscription_plan,
    slot_count: org.purchased_event_slots || 0,
    status: 'pending',
  }).select('*').single()
  if (error?.code === '23505') return 'claimed_elsewhere'
  if (error || !attempt) throw new Error(`could not claim renewal (${error?.message || 'unknown'})`)

  let result
  try {
    result = await chargeProfile({
      customerProfileId: org.anet_customer_profile_id,
      paymentProfileId: org.anet_payment_profile_id,
      amountCents,
      invoiceNumber: invoice,
      description: `ROC plan renewal: ${pkg?.name || org.subscription_plan}`.slice(0, 255),
    })
  } catch (err) {
    const unknown = err instanceof AnetError ? err.unknown : true
    if (unknown) {
      await admin.from('plan_renewal_attempts').update({
        status: 'unknown',
        response_text: err instanceof Error ? err.message.slice(0, 200) : null,
      }).eq('id', attempt.id)
      return 'unknown'
    }
    return recordFailure(admin, org, attempt, null, err instanceof Error ? err.message : 'error', now)
  }

  if (result.outcome === 'approved') {
    await applyRenewal(admin, org, attempt, result.transId, result.last4)
    return 'renewed'
  }
  if (result.outcome === 'held') {
    await admin.from('plan_renewal_attempts').update({
      status: 'held',
      anet_trans_id: result.transId,
      response_text: (result.reason || '').slice(0, 200),
    }).eq('id', attempt.id)
    await admin.from('organizations').update({
      subscription_status: 'past_due',
      past_due_since: org.past_due_since || new Date(now).toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', org.id)
    return 'held'
  }
  return recordFailure(admin, org, attempt, result.transId, result.reason, now)
}

export async function reconcileAttempt(admin, org, attempt) {
  let details = null
  try {
    if (attempt.anet_trans_id) {
      details = await transactionDetails(attempt.anet_trans_id)
    }
  } catch {
    return 'unknown'
  }
  if (!details && attempt.invoice_number) {
    try {
      const { unsettledTransactions } = await import('@/lib/authorizenet/client')
      const list = await unsettledTransactions()
      const found = list.find((item) => (item.invoiceNumber || '').toUpperCase() === attempt.invoice_number.toUpperCase())
      if (found) details = await transactionDetails(found.transId)
    } catch {
      return 'unknown'
    }
  }
  if (details && (details.invoiceNumber || '').toUpperCase() !== attempt.invoice_number.toUpperCase()) {
    return 'unknown'
  }
  if (details && CAPTURED.has(details.status)) {
    await applyRenewal(admin, org, attempt, details.transId, details.last4)
    return 'paid'
  }
  if (details && REVIEW.has(details.status)) {
    await admin.from('plan_renewal_attempts').update({
      status: 'held',
      anet_trans_id: details.transId,
    }).eq('id', attempt.id)
    return 'held'
  }
  if (details && !CAPTURED.has(details.status) && details.status !== 'authorizedPendingCapture') {
    await recordFailure(admin, org, attempt, details.transId, details.status, Date.now())
    return 'declined'
  }
  if (!details && Date.now() - new Date(attempt.created_at).getTime() > 30 * 60 * 1000) {
    await admin.from('plan_renewal_attempts').update({
      status: 'not_charged',
      resolved_at: new Date().toISOString(),
    }).eq('id', attempt.id)
    return 'not_charged'
  }
  return details ? 'unknown' : 'unknown'
}

async function applyRenewal(admin, org, attempt, transId, last4) {
  if (attempt.status === 'paid') return
  const nextEnd = addMonths(attempt.period_end, 1)
  const pkg = getPackageById(attempt.plan_id)
  await admin.from('organizations').update({
    subscription_status: 'active',
    subscription_plan: attempt.plan_id,
    subscription_end_date: nextEnd,
    past_due_since: null,
    card_last4: last4 || org.card_last4,
    ...(pkg ? planLimits(pkg) : {}),
    updated_at: new Date().toISOString(),
  }).eq('id', org.id)
  const { data: claimed } = await admin.from('plan_renewal_attempts').update({
    status: 'paid',
    anet_trans_id: transId,
    resolved_at: new Date().toISOString(),
  }).eq('id', attempt.id).neq('status', 'paid').select('id')
  if (!claimed?.length) return
  await recordLedger(admin, {
    transId,
    organizationId: org.id,
    amountCents: attempt.amount_cents,
    status: 'completed',
    invoiceNumber: attempt.invoice_number,
    description: `ROC plan renewal: ${pkg?.name || attempt.plan_id}`,
    kind: 'renewal',
    metadata: { period_end: nextEnd, slots: attempt.slot_count },
  })
  await admin.from('subscription_history').insert({
    organization_id: org.id,
    plan: attempt.plan_id,
    status: 'active',
    amount: (attempt.amount_cents / 100).toFixed(2),
    currency: 'USD',
    billing_period_start: attempt.period_end,
    billing_period_end: nextEnd,
    stripe_invoice_id: attempt.invoice_number,
    stripe_payment_intent_id: transId,
    paid_at: new Date().toISOString(),
  })
}

async function recordFailure(admin, org, attempt, transId, reason, now) {
  await admin.from('plan_renewal_attempts').update({
    status: 'declined',
    anet_trans_id: transId,
    response_text: String(reason || '').slice(0, 200),
    resolved_at: new Date().toISOString(),
  }).eq('id', attempt.id)
  if (transId) {
    await recordLedger(admin, {
      transId,
      organizationId: org.id,
      amountCents: attempt.amount_cents,
      status: 'failed',
      invoiceNumber: attempt.invoice_number,
      description: `ROC plan renewal: ${attempt.plan_id}`,
      kind: 'renewal',
      metadata: { reason: String(reason || '').slice(0, 200) },
    })
  }
  const last = attempt.attempt_day === RETRY_DAYS[RETRY_DAYS.length - 1]
  await admin.from('organizations').update({
    subscription_status: last ? 'canceled' : 'past_due',
    past_due_since: org.past_due_since || new Date(now).toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', org.id)
  return last ? 'ended' : 'declined'
}

export async function reconcileRenewalByInvoice(invoiceNumber, details) {
  const admin = createAdminClient()
  const { data: attempt } = await admin
    .from('plan_renewal_attempts')
    .select('*')
    .eq('invoice_number', invoiceNumber)
    .maybeSingle()
  if (!attempt) return false
  const { data: org } = await admin
    .from('organizations')
    .select('id, name, subscription_plan, subscription_status, subscription_end_date, purchased_event_slots, anet_customer_profile_id, anet_payment_profile_id, card_last4, past_due_since, cancel_at_period_end')
    .eq('id', attempt.organization_id)
    .single()
  if (!org) return false
  if (CAPTURED.has(details.status)) {
    await applyRenewal(admin, org, attempt, details.transId, details.last4)
  } else if (REVIEW.has(details.status)) {
    await admin.from('plan_renewal_attempts').update({ status: 'held', anet_trans_id: details.transId }).eq('id', attempt.id)
  } else {
    await recordFailure(admin, org, attempt, details.transId, details.status, Date.now())
  }
  return true
}
