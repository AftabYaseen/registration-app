import { getStripe } from './client'

// Platform fee: 5% of the total
export const PLATFORM_FEE_PERCENT = 0.05

export function calculatePlatformFee(amountInCents) {
  return Math.round(amountInCents * PLATFORM_FEE_PERCENT)
}

/**
 * Given an event ID, resolve the organizer's Stripe connected account.
 * Chain: event.created_by -> user_profiles.organization_id -> organizations.stripe_account_id
 */
export async function getOrgStripeAccount(adminClient, eventId) {
  // 1. Get event creator
  const { data: event } = await adminClient
    .from('events')
    .select('created_by')
    .eq('id', eventId)
    .single()

  if (!event) return null

  // 2. Get creator's organization
  const { data: profile } = await adminClient
    .from('user_profiles')
    .select('organization_id')
    .eq('id', event.created_by)
    .single()

  if (!profile?.organization_id) return null

  // 3. Get organization's payment processor info
  const { data: org } = await adminClient
    .from('organizations')
    .select('id, stripe_account_id, stripe_onboarding_complete, payment_processor, authnet_api_login_id, authnet_transaction_key')
    .eq('id', profile.organization_id)
    .single()

  if (!org) return null

  return {
    organizationId: org.id,
    paymentProcessor: org.payment_processor || 'stripe',
    stripeAccountId: org.stripe_account_id || null,
    onboardingComplete: org.stripe_onboarding_complete || false,
    authnetConnected: Boolean(org.authnet_api_login_id && org.authnet_transaction_key)
  }
}

/**
 * Check if a connected account can accept charges
 */
export async function isAccountReady(stripeAccountId) {
  if (!stripeAccountId) return false
  try {
    const stripe = getStripe()
    const account = await stripe.accounts.retrieve(stripeAccountId)
    return account.charges_enabled && account.payouts_enabled
  } catch {
    return false
  }
}
