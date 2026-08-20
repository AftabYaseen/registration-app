import { getStripe } from '@/lib/stripe/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export async function POST(request) {
  try {
    // Authenticate
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = createAdminClient()

    // Get user profile + organization
    const { data: profile } = await admin
      .from('user_profiles')
      .select('role, organization_id')
      .eq('id', user.id)
      .single()

    if (!profile || profile.role !== 'organizer') {
      return Response.json({ error: 'Only organizers can connect Stripe' }, { status: 403 })
    }

    if (!profile.organization_id) {
      return Response.json({ error: 'No organization found' }, { status: 400 })
    }

    const stripe = getStripe()

    // Check if org already has a Stripe account
    const { data: org, error: orgError } = await admin
      .from('organizations')
      .select('id, stripe_account_id')
      .eq('id', profile.organization_id)
      .single()

    if (orgError || !org) {
      console.error('Organization lookup error:', orgError)
      return Response.json({ error: 'Organization not found. ID: ' + profile.organization_id }, { status: 400 })
    }

    let accountId = org.stripe_account_id

    // Create a new Connect account if needed
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: 'standard',
        email: user.email,
        metadata: {
          organization_id: profile.organization_id,
          user_id: user.id
        }
      })
      accountId = account.id

      // Save to database
      const { error: updateError } = await admin
        .from('organizations')
        .update({
          stripe_account_id: accountId,
          stripe_onboarding_complete: false,
          updated_at: new Date().toISOString()
        })
        .eq('id', profile.organization_id)

      if (updateError) {
        console.error('Failed to save stripe_account_id:', updateError)
        return Response.json({
          error: 'Failed to save Stripe account. Make sure the database columns exist. Run: ALTER TABLE organizations ADD COLUMN stripe_account_id text, ADD COLUMN stripe_onboarding_complete boolean DEFAULT false;'
        }, { status: 500 })
      }
    }

    // Create an Account Link for onboarding
    const origin = new URL(request.url).origin
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || origin

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${appUrl}/organizer/payments?stripe=refresh`,
      return_url: `${appUrl}/organizer/payments?stripe=return`,
      type: 'account_onboarding'
    })

    return Response.json({ url: accountLink.url })
  } catch (err) {
    console.error('Stripe Connect onboard error:', err)
    return Response.json({ error: err.message || 'Failed to start onboarding' }, { status: 500 })
  }
}
