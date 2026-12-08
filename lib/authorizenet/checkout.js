import { createAdminClient } from '@/lib/supabase/admin'
import { sendConfirmationEmail } from '@/lib/email/send'
import { getPackageById, planLimits, EXTRA_SLOT_CENTS, TRIAL_DAYS } from '@/lib/stripe/packages'
import {
  AnetError,
  anetConfigured,
  chooseCard,
  hostedPaymentToken,
  chargeProfile,
  hostedPaymentUrl,
  profileFromTransaction,
  refundTransaction,
  savedCards,
  transactionDetails,
  unsettledTransactions,
  voidTransaction,
} from '@/lib/authorizenet/client'
import { isAppInvoice, isTestInvoice, newInvoice, TEST_CENTS, TEST_DESCRIPTION } from '@/lib/authorizenet/invoices'
import { recordLedger } from '@/lib/authorizenet/ledger'

const CAPTURED = new Set(['capturedPendingSettlement', 'settledSuccessfully'])
const REVIEW = new Set(['FDSPendingReview', 'FDSAuthorizedPendingReview', 'underReview', 'approvedReview'])
const DEAD = new Set([
  'declined', 'expired', 'failedReview', 'communicationError', 'generalError',
  'settlementError', 'couldNotVoid', 'returnedItem',
])

export function appUrlFrom(request) {
  const origin = request ? new URL(request.url).origin : ''
  return (process.env.NEXT_PUBLIC_APP_URL || origin || '').replace(/\/$/, '')
}

export function addMonths(iso, months = 1) {
  const date = new Date(iso)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(day, last))
  return date.toISOString()
}

function chargedCents(details) {
  if (details.authAmountCents > 0) return details.authAmountCents
  return details.settleAmountCents
}

function merchantCustomerId(organizationId) {
  return organizationId.replace(/-/g, '').slice(0, 20)
}

async function insertCheckout(row) {
  const admin = createAdminClient()
  const { data, error } = await admin.from('payment_checkouts').insert(row).select('*').single()
  if (error) {
    console.error('[checkout] insert failed:', error.message)
    return { error: 'Payments are not ready yet. Apply the Authorize.net migration, then try again.' }
  }
  return { checkout: data }
}

export async function startTicketCheckout({ registrationIds, userId, email, appUrl }) {
  if (!anetConfigured()) {
    return { ok: false, status: 503, error: 'Payments are temporarily unavailable. Please try again later.' }
  }
  if (!Array.isArray(registrationIds) || registrationIds.length === 0) {
    return { ok: false, status: 400, error: 'Missing registration_ids' }
  }

  const admin = createAdminClient()
  const { data: registrations, error } = await admin
    .from('registrations')
    .select(`
      id, event_id, user_id, quantity, total_amount, payment_status, discount_amount,
      ticket_type:ticket_types(id, name, price),
      event:events(id, title, tax_enabled, tax_rate, tax_label)
    `)
    .in('id', registrationIds)
    .eq('user_id', userId)

  if (error || !registrations?.length || registrations.length !== registrationIds.length) {
    return { ok: false, status: 404, error: 'Registrations not found' }
  }
  if (registrations.some((row) => row.payment_status !== 'pending_payment')) {
    return { ok: false, status: 400, error: 'Some registrations are not awaiting payment' }
  }
  const eventId = registrations[0].event_id
  if (registrations.some((row) => row.event_id !== eventId)) {
    return { ok: false, status: 400, error: 'All registrations must be for the same event' }
  }

  const event = registrations[0].event
  const subtotal = registrations.reduce((sum, row) => sum + (Number(row.total_amount) || 0), 0)
  const taxEnabled = Boolean(event?.tax_enabled) && (parseFloat(event?.tax_rate) || 0) > 0
  const taxRate = taxEnabled ? parseFloat(event.tax_rate) / 100 : 0
  const taxAmount = taxEnabled ? Math.round(subtotal * taxRate * 100) / 100 : 0
  const total = Math.round((subtotal + taxAmount) * 100) / 100
  const amountCents = Math.round(total * 100)
  if (amountCents <= 0) {
    return { ok: false, status: 400, error: 'This registration does not require payment' }
  }

  const invoiceNumber = newInvoice('ticket')
  const description = `ROC ticket: ${event?.title || 'Event'}`.slice(0, 255)
  const lineItems = registrations
    .filter((row) => Number(row.total_amount) > 0)
    .slice(0, 30)
    .map((row, index) => ({
      itemId: String(index + 1),
      name: (row.ticket_type?.name || 'Ticket').slice(0, 31),
      description: (event?.title || 'Event registration').slice(0, 255),
      quantity: '1',
      unitPrice: Number(row.total_amount).toFixed(2),
    }))

  const created = await insertCheckout({
    purpose: 'ticket',
    invoice_number: invoiceNumber,
    amount_cents: amountCents,
    description,
    registration_ids: registrationIds,
    user_id: userId,
    metadata: {
      event_id: eventId,
      tax_cents: Math.round(taxAmount * 100),
      subtotal_cents: Math.round(subtotal * 100),
    },
  })
  if (created.error) return { ok: false, status: 500, error: created.error }

  try {
    const token = await hostedPaymentToken({
      amountCents,
      invoiceNumber,
      description,
      transactionType: 'authCaptureTransaction',
      returnUrl: `${appUrl}/api/authorizenet/return?checkout=${created.checkout.id}`,
      cancelUrl: `${appUrl}/e/${eventId}?payment=cancelled`,
      customer: { email, id: merchantCustomerId(userId) },
      lineItems,
      tax: taxEnabled
        ? {
            amount: taxAmount.toFixed(2),
            name: (event.tax_label || 'Tax').slice(0, 31),
            description: `${event.tax_label || 'Tax'} at ${event.tax_rate}%`.slice(0, 255),
          }
        : undefined,
    })
    await admin
      .from('registrations')
      .update({ authnet_invoice_num: invoiceNumber })
      .in('id', registrationIds)
    return { ok: true, token, url: hostedPaymentUrl(), checkoutId: created.checkout.id }
  } catch (err) {
    await admin.from('payment_checkouts').update({
      status: 'failed',
      outcome: 'hosted_page_failed',
      updated_at: new Date().toISOString(),
    }).eq('id', created.checkout.id)
    const message = err instanceof AnetError ? err.message : 'Could not open the payment page'
    console.error('[checkout] ticket hosted page failed:', err instanceof AnetError ? err.code : 'error')
    return { ok: false, status: 502, error: message }
  }
}

export async function startPlanCheckout({ organizationId, userId, email, packageId, appUrl, returnTo }) {
  if (!anetConfigured()) {
    return { ok: false, status: 503, error: 'Payments are temporarily unavailable. Please try again later.' }
  }
  const pkg = getPackageById(packageId)
  if (!pkg) return { ok: false, status: 400, error: 'Invalid package' }

  const admin = createAdminClient()
  const { data: org, error: orgError } = await admin
    .from('organizations')
    .select('id, name, subscription_plan, subscription_status, billing_source, anet_customer_profile_id, anet_payment_profile_id, purchased_event_slots')
    .eq('id', organizationId)
    .single()
  if (!org && !orgError) return { ok: false, status: 404, error: 'Organization not found' }
  if (orgError?.code === 'PGRST116') return { ok: false, status: 404, error: 'Organization not found' }
  if (orgError || !org) {
    return { ok: false, status: 500, error: 'Billing is not ready yet. Apply the Authorize.net migration, then try again.' }
  }

  // A card is already on file. Change the plan without starting another trial.
  if (org.billing_source === 'authorize_net' && org.anet_payment_profile_id && org.subscription_status !== 'canceled') {
    await applyPlanLimits(admin, org.id, pkg)
    return { ok: true, changed: true, plan: pkg.id }
  }

  const invoiceNumber = newInvoice('plan')
  const trialEnds = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const description = `ROC plan: ${pkg.name} monthly`.slice(0, 255)
  const created = await insertCheckout({
    purpose: 'plan',
    invoice_number: invoiceNumber,
    amount_cents: pkg.price,
    description,
    organization_id: organizationId,
    user_id: userId,
    plan_id: pkg.id,
    metadata: { trial_ends_at: trialEnds, return_to: returnTo || 'signup', email: email || null },
  })
  if (created.error) return { ok: false, status: 500, error: created.error }

  try {
    const token = await hostedPaymentToken({
      amountCents: pkg.price,
      invoiceNumber,
      description,
      // Authorize the plan price so the card can cover it, then void. The first
      // captured charge is the renewal when the 14-day trial ends.
      transactionType: 'authOnlyTransaction',
      createProfile: true,
      customer: { email, id: merchantCustomerId(organizationId) },
      returnUrl: `${appUrl}/api/billing/return?checkout=${created.checkout.id}`,
      cancelUrl: returnTo === 'billing'
        ? `${appUrl}/organizer/billing?plan_cancelled=1`
        : `${appUrl}/register/cancelled?package=${pkg.id}`,
    })
    return { ok: true, token, url: hostedPaymentUrl(), checkoutId: created.checkout.id }
  } catch (err) {
    await admin.from('payment_checkouts').update({
      status: 'failed',
      outcome: 'hosted_page_failed',
      updated_at: new Date().toISOString(),
    }).eq('id', created.checkout.id)
    const message = err instanceof AnetError ? err.message : 'Could not open the payment page'
    console.error('[checkout] plan hosted page failed:', err instanceof AnetError ? err.code : 'error')
    return { ok: false, status: 502, error: message }
  }
}

export async function startSlotCheckout({ organizationId, userId, email }) {
  if (!anetConfigured()) {
    return { ok: false, status: 503, error: 'Payments are temporarily unavailable. Please try again later.' }
  }
  const admin = createAdminClient()
  const { data: org } = await admin
    .from('organizations')
    .select('id, subscription_status, billing_source, anet_customer_profile_id, anet_payment_profile_id, purchased_event_slots, card_last4')
    .eq('id', organizationId)
    .single()
  if (!org) return { ok: false, status: 404, error: 'Organization not found' }
  if (org.billing_source !== 'authorize_net' || !org.anet_payment_profile_id) {
    return { ok: false, status: 400, error: 'Save a card on a plan before adding event slots.' }
  }
  if (org.subscription_status === 'past_due' || org.subscription_status === 'canceled') {
    return { ok: false, status: 400, error: 'Update the card on file before adding event slots.' }
  }

  // During the trial the slot is included in the first renewal charge.
  if (org.subscription_status === 'trialing') {
    const next = (org.purchased_event_slots || 0) + 1
    const { error } = await admin
      .from('organizations')
      .update({ purchased_event_slots: next, updated_at: new Date().toISOString() })
      .eq('id', organizationId)
      .eq('purchased_event_slots', org.purchased_event_slots || 0)
    if (error) return { ok: false, status: 409, error: 'Could not add the slot. Please try again.' }
    return { ok: true, added: true, charged: false }
  }

  const invoiceNumber = newInvoice('slot')
  let result
  try {
    result = await chargeProfile({
      customerProfileId: org.anet_customer_profile_id,
      paymentProfileId: org.anet_payment_profile_id,
      amountCents: EXTRA_SLOT_CENTS,
      invoiceNumber,
      description: 'ROC extra event slot',
    })
  } catch (err) {
    const unknown = err instanceof AnetError ? err.unknown : true
    console.error('[checkout] slot charge failed:', err instanceof AnetError ? err.code : 'error')
    return {
      ok: false,
      status: 502,
      error: unknown
        ? 'The slot charge did not get a clear answer. Check Authorize.net before trying again.'
        : (err instanceof Error ? err.message : 'Could not charge the card'),
    }
  }

  if (result.outcome !== 'approved') {
    if (result.transId) {
      await recordLedger(admin, {
        transId: result.transId,
        organizationId,
        amountCents: EXTRA_SLOT_CENTS,
        status: 'failed',
        invoiceNumber,
        description: 'ROC extra event slot',
        kind: 'slot',
      })
    }
    return { ok: false, status: 402, error: result.reason || 'The card was declined.' }
  }

  const next = (org.purchased_event_slots || 0) + 1
  await admin.from('organizations').update({
    purchased_event_slots: next,
    updated_at: new Date().toISOString(),
  }).eq('id', organizationId)
  await recordLedger(admin, {
    transId: result.transId,
    organizationId,
    amountCents: EXTRA_SLOT_CENTS,
    status: 'completed',
    invoiceNumber,
    description: 'ROC extra event slot',
    kind: 'slot',
    metadata: { user_id: userId, email: email || null },
  })
  return { ok: true, added: true, charged: true }
}

export async function startTestCheckout({ adminId, appUrl }) {
  if (!anetConfigured()) {
    return { ok: false, status: 503, error: 'Authorize.net keys are not set.' }
  }
  const admin = createAdminClient()
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { count, error: countError } = await admin
    .from('payment_tests')
    .select('id', { count: 'exact', head: true })
    .eq('admin_id', adminId)
    .gte('created_at', since)
  if (countError) {
    console.error('[payment-test] rate limit failed:', countError.message)
    return { ok: false, status: 503, error: 'The rate limit could not be checked, so the charge was not sent.' }
  }
  if ((count || 0) >= 5) {
    return { ok: false, status: 429, error: 'Limit reached: 5 test charges per hour. Please wait and try again.' }
  }

  const invoiceNumber = newInvoice('test')
  const created = await insertCheckout({
    purpose: 'test',
    invoice_number: invoiceNumber,
    amount_cents: TEST_CENTS,
    description: TEST_DESCRIPTION,
    user_id: adminId,
    metadata: {},
  })
  if (created.error) return { ok: false, status: 500, error: created.error }

  const { error: testError } = await admin.from('payment_tests').insert({
    admin_id: adminId,
    amount_cents: TEST_CENTS,
    invoice_number: invoiceNumber,
    description: TEST_DESCRIPTION,
    status: 'pending',
    checkout_id: created.checkout.id,
  })
  if (testError) {
    console.error('[payment-test] log insert failed:', testError.message)
    return { ok: false, status: 500, error: 'Could not record the test, so the charge was not sent.' }
  }

  try {
    const token = await hostedPaymentToken({
      amountCents: TEST_CENTS,
      invoiceNumber,
      description: TEST_DESCRIPTION,
      transactionType: 'authCaptureTransaction',
      duplicateWindowSeconds: 0,
      returnUrl: `${appUrl}/api/admin/payment-test/return?checkout=${created.checkout.id}`,
      cancelUrl: `${appUrl}/admin/payment-test?cancelled=1`,
    })
    return { ok: true, token, url: hostedPaymentUrl(), checkoutId: created.checkout.id }
  } catch (err) {
    await admin.from('payment_checkouts').update({ status: 'failed', outcome: 'hosted_page_failed' }).eq('id', created.checkout.id)
    await admin.from('payment_tests').update({
      status: 'error',
      response_message: err instanceof AnetError ? err.message.slice(0, 500) : 'Could not open the payment page',
    }).eq('checkout_id', created.checkout.id)
    return { ok: false, status: 502, error: err instanceof AnetError ? err.message : 'Could not open the payment page' }
  }
}

export async function resolveCheckout(checkoutId, transIdHint, { wait = false } = {}) {
  const admin = createAdminClient()
  const { data: checkout } = await admin.from('payment_checkouts').select('*').eq('id', checkoutId).maybeSingle()
  if (!checkout) return { result: 'not_found' }
  if (['captured', 'voided', 'failed'].includes(checkout.status)) {
    return { result: checkout.status, checkout }
  }

  let transId = transIdHint || checkout.anet_trans_id || null
  if (!transId) transId = await findTransId(checkout.invoice_number)
  if (!transId && wait) {
    for (let attempt = 0; attempt < 3 && !transId; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      transId = await findTransId(checkout.invoice_number)
    }
  }
  if (!transId) return { result: 'no_payment', checkout }

  let details
  try {
    details = await transactionDetails(transId)
  } catch (err) {
    console.error('[checkout] details failed:', err instanceof AnetError ? err.code : 'error')
    return { result: 'retry_later', checkout }
  }

  const invoice = (details.invoiceNumber || '').toUpperCase()
  if (!isAppInvoice(invoice) || invoice !== checkout.invoice_number.toUpperCase()) {
    console.error('[checkout] invoice mismatch', checkout.id)
    return { result: 'mismatch', checkout }
  }
  if (chargedCents(details) !== checkout.amount_cents) {
    console.error('[checkout] amount mismatch', checkout.id)
    if (details.status === 'authorizedPendingCapture' || details.status === 'capturedPendingSettlement') {
      await voidTransaction(details.transId).catch(() => null)
    }
    return { result: 'mismatch', checkout }
  }

  if (!checkout.anet_trans_id) {
    await admin.from('payment_checkouts').update({ anet_trans_id: details.transId }).eq('id', checkout.id).is('anet_trans_id', null)
  }

  if (checkout.purpose === 'plan') return resolvePlan(admin, checkout, details)
  if (checkout.purpose === 'test') return resolveTest(admin, checkout, details)
  if (checkout.purpose === 'slot') return resolveCapturedCharge(admin, checkout, details, 'slot')
  return resolveTicket(admin, checkout, details)
}

async function findTransId(invoiceNumber) {
  try {
    const list = await unsettledTransactions()
    const found = list.find((item) => (item.invoiceNumber || '').toUpperCase() === invoiceNumber.toUpperCase())
    return found?.transId || null
  } catch (err) {
    console.error('[checkout] unsettled list failed:', err instanceof AnetError ? err.code : 'error')
    return null
  }
}

async function resolveTicket(admin, checkout, details) {
  if (details.status === 'voided' || DEAD.has(details.status)) {
    await admin.from('payment_checkouts').update({
      status: details.status === 'voided' ? 'voided' : 'failed',
      outcome: details.status,
      anet_trans_id: details.transId,
      resolved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', checkout.id).in('status', ['pending', 'resolving', 'expired'])
    await recordLedger(admin, {
      transId: details.status === 'voided' ? `${details.transId}:void` : details.transId,
      registrationId: checkout.registration_ids?.[0] || null,
      amountCents: checkout.amount_cents,
      status: details.status === 'voided' ? 'voided' : 'failed',
      invoiceNumber: checkout.invoice_number,
      description: checkout.description,
      kind: details.status === 'voided' ? 'void' : 'ticket',
      metadata: { registration_ids: checkout.registration_ids, transaction_status: details.status },
    })
    return { result: details.status === 'voided' ? 'voided' : 'failed', checkout }
  }
  if (REVIEW.has(details.status) || details.responseCode === 4) {
    return { result: 'pending_review', checkout }
  }
  if (!CAPTURED.has(details.status)) return { result: 'retry_later', checkout }

  const ids = checkout.registration_ids || []
  const { data: existing } = await admin.from('registrations').select('id, payment_status, discount_amount').in('id', ids)
  const alreadyPaid = existing?.length && existing.every((row) => row.payment_status === 'paid')
  if (alreadyPaid) {
    await releaseDuplicate(admin, checkout, details)
    return { result: 'voided', checkout }
  }

  const { data: updated, error } = await admin
    .from('registrations')
    .update({
      status: 'confirmed',
      payment_status: 'paid',
      authnet_invoice_num: checkout.invoice_number,
      updated_at: new Date().toISOString(),
    })
    .in('id', ids)
    .eq('payment_status', 'pending_payment')
    .select('id')
  if (error) {
    console.error('[checkout] registration update failed:', error.message)
    return { result: 'retry_later', checkout }
  }

  const discount = (existing || []).reduce((sum, row) => sum + (Number(row.discount_amount) || 0), 0)
  await recordLedger(admin, {
    transId: details.transId,
    registrationId: ids[0] || null,
    amountCents: checkout.amount_cents,
    status: 'completed',
    discountAmount: discount,
    invoiceNumber: checkout.invoice_number,
    description: checkout.description,
    kind: 'ticket',
    metadata: {
      registration_ids: ids,
      tax_cents: checkout.metadata?.tax_cents || 0,
      transaction_status: details.status,
    },
  })
  await admin.from('payment_checkouts').update({
    status: 'captured',
    outcome: details.status,
    anet_trans_id: details.transId,
    resolved_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', checkout.id)

  if (updated?.length) await sendTicketEmails(admin, ids)
  return { result: 'captured', checkout }
}

async function releaseDuplicate(admin, checkout, details) {
  let outcome = null
  try {
    if (details.status === 'capturedPendingSettlement' || details.status === 'authorizedPendingCapture') {
      outcome = await voidTransaction(details.transId)
    } else if (details.status === 'settledSuccessfully') {
      outcome = await refundTransaction(details.transId, chargedCents(details))
    }
  } catch (err) {
    console.error('[checkout] duplicate release failed:', err instanceof AnetError ? err.code : 'error')
  }
  const released = outcome?.outcome === 'approved'
  await recordLedger(admin, {
    transId: released && outcome.transId && outcome.transId !== details.transId
      ? outcome.transId
      : `${details.transId}:${details.status === 'settledSuccessfully' ? 'refund' : 'void'}`,
    registrationId: checkout.registration_ids?.[0] || null,
    amountCents: checkout.amount_cents,
    status: details.status === 'settledSuccessfully' ? 'refunded' : 'voided',
    invoiceNumber: checkout.invoice_number,
    description: checkout.description,
    kind: details.status === 'settledSuccessfully' ? 'refund' : 'void',
    metadata: { duplicate_of: details.transId, released },
  })
  await admin.from('payment_checkouts').update({
    status: 'voided',
    outcome: 'duplicate',
    anet_trans_id: details.transId,
    resolved_at: new Date().toISOString(),
  }).eq('id', checkout.id).in('status', ['pending', 'resolving', 'expired'])
  if (!released) console.error('[checkout] duplicate ticket charge still open', checkout.id)
}

async function resolveCapturedCharge(admin, checkout, details, kind) {
  if (!CAPTURED.has(details.status)) {
    if (DEAD.has(details.status) || details.status === 'voided') {
      await admin.from('payment_checkouts').update({
        status: details.status === 'voided' ? 'voided' : 'failed',
        outcome: details.status,
        anet_trans_id: details.transId,
        resolved_at: new Date().toISOString(),
      }).eq('id', checkout.id)
      return { result: 'failed', checkout }
    }
    if (REVIEW.has(details.status)) return { result: 'pending_review', checkout }
    return { result: 'retry_later', checkout }
  }
  const { data: claimed } = await admin.from('payment_checkouts').update({
    status: 'captured',
    outcome: details.status,
    anet_trans_id: details.transId,
    resolved_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', checkout.id).in('status', ['pending', 'resolving']).select('id')

  await recordLedger(admin, {
    transId: details.transId,
    organizationId: checkout.organization_id,
    registrationId: checkout.registration_ids?.[0] || null,
    amountCents: checkout.amount_cents,
    status: 'completed',
    invoiceNumber: checkout.invoice_number,
    description: checkout.description,
    kind,
  })
  if (claimed?.length && kind === 'slot' && checkout.organization_id) {
    const { data: org } = await admin.from('organizations').select('purchased_event_slots').eq('id', checkout.organization_id).single()
    await admin.from('organizations').update({
      purchased_event_slots: (org?.purchased_event_slots || 0) + 1,
      updated_at: new Date().toISOString(),
    }).eq('id', checkout.organization_id)
  }
  return { result: 'captured', checkout }
}

async function resolvePlan(admin, checkout, details) {
  if (CAPTURED.has(details.status)) {
    // The authorization was captured (it should have been voided). Treat it as the first paid month.
    return activatePlanFromCapture(admin, checkout, details)
  }
  if (DEAD.has(details.status)) {
    await admin.from('payment_checkouts').update({
      status: 'failed',
      outcome: details.status,
      anet_trans_id: details.transId,
      resolved_at: new Date().toISOString(),
    }).eq('id', checkout.id)
    return { result: 'failed', checkout }
  }
  if (REVIEW.has(details.status)) return { result: 'pending_review', checkout }

  const stored = checkout.metadata || {}
  let customerProfileId = details.customerProfileId || stored.customerProfileId || null
  let paymentProfileId = details.paymentProfileId || stored.paymentProfileId || null
  if (details.status === 'authorizedPendingCapture' && (!customerProfileId || !paymentProfileId)) {
    const made = await profileFromTransaction(details.transId).catch(() => null)
    customerProfileId = customerProfileId || made?.customerProfileId || null
    paymentProfileId = paymentProfileId || made?.paymentProfileId || null
  }
  if (customerProfileId && !paymentProfileId) {
    const card = chooseCard(await savedCards(customerProfileId).catch(() => []))
    paymentProfileId = card?.paymentProfileId || null
  }
  if (!customerProfileId || !paymentProfileId) {
    if (details.status === 'voided' && stored.customerProfileId && stored.paymentProfileId) {
      return finishTrial(admin, checkout, {
        customerProfileId: stored.customerProfileId,
        paymentProfileId: stored.paymentProfileId,
        last4: stored.last4 || details.last4,
        authTransId: details.transId,
      })
    }
    return { result: 'retry_later', checkout }
  }

  await admin.from('payment_checkouts').update({
    metadata: {
      ...stored,
      customerProfileId,
      paymentProfileId,
      last4: details.last4,
    },
  }).eq('id', checkout.id)

  if (details.status === 'voided') {
    return finishTrial(admin, checkout, {
      customerProfileId,
      paymentProfileId,
      last4: details.last4,
      authTransId: details.transId,
    })
  }
  if (details.status !== 'authorizedPendingCapture') return { result: 'retry_later', checkout }

  let voided
  try {
    voided = await voidTransaction(details.transId)
  } catch (err) {
    console.error('[checkout] plan void failed:', err instanceof AnetError ? err.code : 'error')
    return { result: 'retry_later', checkout }
  }
  const after = await transactionDetails(details.transId).catch(() => null)
  if (after?.status !== 'voided' && voided.outcome !== 'approved') {
    return { result: 'retry_later', checkout }
  }
  await recordLedger(admin, {
    transId: voided.transId && voided.transId !== details.transId ? voided.transId : `${details.transId}:void`,
    organizationId: checkout.organization_id,
    amountCents: checkout.amount_cents,
    status: 'voided',
    invoiceNumber: checkout.invoice_number,
    description: checkout.description,
    kind: 'void',
    metadata: { auth_trans_id: details.transId, trial: true },
  })
  return finishTrial(admin, checkout, {
    customerProfileId,
    paymentProfileId,
    last4: details.last4,
    authTransId: details.transId,
  })
}

async function finishTrial(admin, checkout, card) {
  const pkg = getPackageById(checkout.plan_id)
  if (!pkg) return { result: 'failed', checkout }
  const trialEnds = checkout.metadata?.trial_ends_at || new Date(Date.now() + TRIAL_DAYS * 86400000).toISOString()
  const { error } = await admin.from('organizations').update({
    billing_source: 'authorize_net',
    anet_customer_profile_id: card.customerProfileId,
    anet_payment_profile_id: card.paymentProfileId,
    card_last4: card.last4,
    subscription_plan: pkg.id,
    subscription_status: 'trialing',
    trial_ends_at: trialEnds,
    subscription_start_date: new Date().toISOString(),
    subscription_end_date: trialEnds,
    cancel_at_period_end: false,
    past_due_since: null,
    ...planLimits(pkg),
    updated_at: new Date().toISOString(),
  }).eq('id', checkout.organization_id)
  if (error) {
    console.error('[checkout] trial update failed:', error.message)
    return { result: 'retry_later', checkout }
  }
  await admin.from('subscription_history').insert({
    organization_id: checkout.organization_id,
    plan: pkg.id,
    status: 'trialing',
    amount: 0,
    currency: 'USD',
    billing_period_start: new Date().toISOString(),
    billing_period_end: trialEnds,
    paid_at: null,
  })
  await admin.from('payment_checkouts').update({
    status: 'captured',
    outcome: 'trial_started',
    anet_trans_id: card.authTransId,
    resolved_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', checkout.id)
  return { result: 'captured', checkout }
}

async function activatePlanFromCapture(admin, checkout, details) {
  const pkg = getPackageById(checkout.plan_id)
  if (!pkg) return { result: 'failed', checkout }
  let customerProfileId = details.customerProfileId
  let paymentProfileId = details.paymentProfileId
  if (!customerProfileId) {
    const made = await profileFromTransaction(details.transId).catch(() => null)
    customerProfileId = made?.customerProfileId || null
    paymentProfileId = paymentProfileId || made?.paymentProfileId || null
  }
  const periodEnd = addMonths(new Date().toISOString(), 1)
  await admin.from('organizations').update({
    billing_source: 'authorize_net',
    anet_customer_profile_id: customerProfileId,
    anet_payment_profile_id: paymentProfileId,
    card_last4: details.last4,
    subscription_plan: pkg.id,
    subscription_status: 'active',
    trial_ends_at: null,
    subscription_start_date: new Date().toISOString(),
    subscription_end_date: periodEnd,
    cancel_at_period_end: false,
    past_due_since: null,
    ...planLimits(pkg),
    updated_at: new Date().toISOString(),
  }).eq('id', checkout.organization_id)
  await recordLedger(admin, {
    transId: details.transId,
    organizationId: checkout.organization_id,
    amountCents: checkout.amount_cents,
    status: 'completed',
    invoiceNumber: checkout.invoice_number,
    description: checkout.description,
    kind: 'plan',
  })
  await admin.from('payment_checkouts').update({
    status: 'captured',
    outcome: 'captured',
    anet_trans_id: details.transId,
    resolved_at: new Date().toISOString(),
  }).eq('id', checkout.id)
  return { result: 'captured', checkout }
}

async function applyPlanLimits(admin, organizationId, pkg) {
  await admin.from('organizations').update({
    subscription_plan: pkg.id,
    ...planLimits(pkg),
    updated_at: new Date().toISOString(),
  }).eq('id', organizationId)
}

async function resolveTest(admin, checkout, details) {
  if (!isTestInvoice(checkout.invoice_number)) return { result: 'mismatch', checkout }
  if ((details.description || '') && details.description !== TEST_DESCRIPTION) {
    console.error('[payment-test] description mismatch', checkout.id)
    return { result: 'mismatch', checkout }
  }
  const status = CAPTURED.has(details.status)
    ? 'approved'
    : details.status === 'voided'
      ? 'voided'
      : details.responseCode === 2 || details.status === 'declined'
        ? 'declined'
        : REVIEW.has(details.status)
          ? 'held'
          : DEAD.has(details.status)
            ? 'error'
            : null
  if (!status) return { result: 'retry_later', checkout }

  await admin.from('payment_tests').update({
    status,
    authnet_transaction_id: details.transId,
    response_code: details.responseCode != null ? String(details.responseCode) : null,
    response_message: details.status,
    transaction_status: details.status,
    voided_at: status === 'voided' ? new Date().toISOString() : null,
  }).eq('invoice_number', checkout.invoice_number)

  if (status === 'approved') {
    await recordLedger(admin, {
      transId: details.transId,
      amountCents: TEST_CENTS,
      status: 'completed',
      invoiceNumber: checkout.invoice_number,
      description: TEST_DESCRIPTION,
      kind: 'test',
      metadata: { admin_id: checkout.user_id },
    })
  }
  await admin.from('payment_checkouts').update({
    status: status === 'approved' ? 'captured' : status === 'voided' ? 'voided' : status === 'declined' || status === 'error' ? 'failed' : 'resolving',
    outcome: details.status,
    anet_trans_id: details.transId,
    resolved_at: status === 'held' ? null : new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', checkout.id)
  return { result: status === 'approved' ? 'captured' : status, checkout }
}

export async function voidRecordedTest(testId) {
  const admin = createAdminClient()
  const { data: row } = await admin.from('payment_tests').select('*').eq('id', testId).maybeSingle()
  if (!row) return { ok: false, status: 404, error: 'That test charge could not be found.' }
  if (!isTestInvoice(row.invoice_number) || row.description !== TEST_DESCRIPTION || row.amount_cents !== TEST_CENTS) {
    return { ok: false, status: 400, error: 'That row is not a registration-app test charge. It was not voided.' }
  }
  if (row.status === 'voided' || row.voided_at) return { ok: true, message: 'This charge is already voided.' }
  if (!row.authnet_transaction_id) return { ok: false, status: 400, error: 'This attempt has no transaction id to void.' }

  let details
  try {
    details = await transactionDetails(row.authnet_transaction_id)
  } catch (err) {
    return { ok: false, status: 502, error: err instanceof AnetError ? err.message : 'Authorize.net did not return this transaction.' }
  }
  if ((details.invoiceNumber || '').toUpperCase() !== row.invoice_number.toUpperCase()) {
    return { ok: false, status: 400, error: 'This transaction does not match the test invoice. It was not voided.' }
  }
  if (details.description && details.description !== TEST_DESCRIPTION) {
    return { ok: false, status: 400, error: 'This transaction is not a registration-app test charge. It was not voided.' }
  }
  if (chargedCents(details) !== TEST_CENTS) {
    return { ok: false, status: 400, error: 'This transaction is not a $1.00 test charge. It was not voided.' }
  }
  if (details.status === 'voided') {
    await admin.from('payment_tests').update({ status: 'voided', transaction_status: 'voided', voided_at: new Date().toISOString() }).eq('id', row.id)
    return { ok: true, message: 'This charge is already voided.' }
  }
  if (details.status === 'settledSuccessfully' || details.status === 'refundSettledSuccessfully') {
    await admin.from('payment_tests').update({ transaction_status: details.status }).eq('id', row.id)
    return { ok: false, status: 400, error: 'This charge has settled and can no longer be voided.' }
  }

  const result = await voidTransaction(details.transId)
  if (result.outcome !== 'approved') {
    const lower = (result.reason || '').toLowerCase()
    if (lower.includes('already voided')) {
      await admin.from('payment_tests').update({ status: 'voided', transaction_status: 'voided', voided_at: new Date().toISOString() }).eq('id', row.id)
      return { ok: true, message: 'This charge is already voided.' }
    }
    return { ok: false, status: 502, error: result.reason || 'The void was not approved.' }
  }
  await admin.from('payment_tests').update({
    status: 'voided',
    transaction_status: 'voided',
    voided_at: new Date().toISOString(),
  }).eq('id', row.id)
  await recordLedger(admin, {
    transId: result.transId && result.transId !== details.transId ? result.transId : `${details.transId}:void`,
    amountCents: TEST_CENTS,
    status: 'voided',
    invoiceNumber: row.invoice_number,
    description: TEST_DESCRIPTION,
    kind: 'void',
    metadata: { test_id: row.id, auth_trans_id: details.transId },
  })
  return { ok: true, message: `Voided. Transaction ${result.transId}.` }
}

async function sendTicketEmails(admin, registrationIds) {
  try {
    const { data: regs } = await admin
      .from('registrations')
      .select('*, ticket_type:ticket_types(*), custom_field_responses')
      .in('id', registrationIds)
    if (!regs?.length) return
    const { data: event } = await admin
      .from('events')
      .select('id, title, start_date, end_date, venue_name, venue_city, venue_country, is_virtual, virtual_platform')
      .eq('id', regs[0].event_id)
      .single()
    const { data: profile } = await admin.from('user_profiles').select('email').eq('id', regs[0].user_id).single()
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
    const accountEmail = profile?.email
    if (accountEmail && event) {
      await sendConfirmationEmail({
        to: accountEmail,
        registration: regs[0],
        event,
        ticketType: regs[0].ticket_type,
        appUrl,
      })
    }
    const sent = new Set([accountEmail].filter(Boolean).map((value) => value.toLowerCase()))
    for (const reg of regs) {
      const attendeeEmail = reg.custom_field_responses?.attendee_email
      if (!attendeeEmail || sent.has(String(attendeeEmail).toLowerCase())) continue
      sent.add(String(attendeeEmail).toLowerCase())
      await sendConfirmationEmail({
        to: attendeeEmail,
        registration: reg,
        event,
        ticketType: reg.ticket_type,
        appUrl,
      })
    }
  } catch (err) {
    console.error('[email] paid confirmation failed:', err instanceof Error ? err.message : 'error')
  }
}

export async function sweepCheckouts() {
  const admin = createAdminClient()
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { data: open, error } = await admin
    .from('payment_checkouts')
    .select('id, status, invoice_number, created_at, purpose')
    .in('status', ['pending', 'resolving'])
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(100)
  if (error) {
    console.error('[sweep] list failed:', error.message)
    return { error: 1 }
  }
  const report = {}
  const bump = (key) => { report[key] = (report[key] || 0) + 1 }
  let unsettled = null
  try {
    unsettled = await unsettledTransactions()
  } catch (err) {
    console.error('[sweep] unsettled list failed:', err instanceof AnetError ? err.code : 'error')
  }
  for (const checkout of open || []) {
    const hint = unsettled?.find((item) => (item.invoiceNumber || '').toUpperCase() === checkout.invoice_number.toUpperCase())?.transId
    if (hint || checkout.status === 'resolving') {
      try {
        const result = await resolveCheckout(checkout.id, hint)
        bump(result.result)
      } catch (err) {
        bump('error')
        console.error('[sweep] resolve failed:', err instanceof Error ? err.message : 'error')
      }
    } else if (checkout.status === 'pending' && unsettled && Date.now() - new Date(checkout.created_at).getTime() > 2 * 60 * 60 * 1000) {
      await admin.from('payment_checkouts').update({
        status: 'expired',
        outcome: 'not_paid',
        updated_at: new Date().toISOString(),
      }).eq('id', checkout.id).eq('status', 'pending')
      if (checkout.purpose === 'test') {
        await admin.from('payment_tests').update({
          status: 'error',
          response_message: 'Payment page expired before a charge',
        }).eq('invoice_number', checkout.invoice_number).eq('status', 'pending')
      }
      bump('expired')
    }
  }
  return report
}

export async function destinationFor(checkoutId, result) {
  const admin = createAdminClient()
  const { data: checkout } = await admin.from('payment_checkouts').select('*').eq('id', checkoutId).maybeSingle()
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  if (!checkout) return `${appUrl}/dashboard`
  if (checkout.purpose === 'ticket') {
    const registrationId = checkout.registration_ids?.[0]
    const eventId = checkout.metadata?.event_id || ''
    if (result.result === 'captured') return `${appUrl}/registrations/${registrationId}/confirmation?payment=success`
    if (result.result === 'no_payment' || result.result === 'retry_later' || result.result === 'pending_review') {
      return `${appUrl}/registrations/${registrationId}/confirmation?payment=processing`
    }
    return `${appUrl}/e/${eventId}?payment=error`
  }
  if (checkout.purpose === 'plan') {
    if (result.result === 'captured') {
      return checkout.metadata?.return_to === 'billing'
        ? `${appUrl}/organizer/billing?plan=started`
        : `${appUrl}/register/success?checkout=${checkout.id}`
    }
    return checkout.metadata?.return_to === 'billing'
      ? `${appUrl}/organizer/billing?plan_cancelled=1`
      : `${appUrl}/register/cancelled?package=${checkout.plan_id || ''}`
  }
  if (checkout.purpose === 'test') {
    return `${appUrl}/admin/payment-test?checkout=${checkout.id}`
  }
  return `${appUrl}/organizer/billing`
}
