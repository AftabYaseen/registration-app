import { getStripe } from '@/lib/stripe/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export async function GET() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = createAdminClient()

    const { data: profile } = await admin
      .from('user_profiles')
      .select('role, organization_id')
      .eq('id', user.id)
      .single()

    if (!profile?.organization_id) {
      return Response.json({ connected: false, charges_enabled: false, payouts_enabled: false, onboarding_complete: false })
    }

    const { data: org } = await admin
      .from('organizations')
      .select('stripe_account_id, stripe_onboarding_complete')
      .eq('id', profile.organization_id)
      .single()

    if (!org?.stripe_account_id) {
      return Response.json({ connected: false, charges_enabled: false, payouts_enabled: false, onboarding_complete: false })
    }

    // Check account status with Stripe
    try {
      const stripe = getStripe()
      const account = await stripe.accounts.retrieve(org.stripe_account_id)

      const chargesEnabled = account.charges_enabled
      const payoutsEnabled = account.payouts_enabled
      const onboardingComplete = chargesEnabled && payoutsEnabled

      // Update DB if status changed
      if (onboardingComplete !== org.stripe_onboarding_complete) {
        await admin
          .from('organizations')
          .update({
            stripe_onboarding_complete: onboardingComplete,
            updated_at: new Date().toISOString()
          })
          .eq('id', profile.organization_id)
      }

      return Response.json({
        connected: true,
        charges_enabled: chargesEnabled,
        payouts_enabled: payoutsEnabled,
        onboarding_complete: onboardingComplete
      })
    } catch {
      return Response.json({
        connected: true,
        charges_enabled: false,
        payouts_enabled: false,
        onboarding_complete: false
      })
    }
  } catch (err) {
    console.error('Stripe Connect status error:', err)
    return Response.json({ error: 'Failed to check status' }, { status: 500 })
  }
}
