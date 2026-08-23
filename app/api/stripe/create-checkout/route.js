import { getStripe } from '@/lib/stripe/client'
import { getPackageById } from '@/lib/stripe/packages'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export async function POST(request) {
  try {
    const body = await request.json()
    const { packageId, userId: bodyUserId, organizationId: bodyOrgId, email: bodyEmail } = body

    if (!packageId) {
      return Response.json({ error: 'Missing required field: packageId' }, { status: 400 })
    }

    const admin = createAdminClient()

    // Prefer the server session — but during organizer signup email confirmation
    // may not have completed yet, leaving no session cookie. In that case we
    // accept the client-supplied userId + organizationId and verify server-side
    // that the org actually belongs to that user (admin client, bypasses RLS).
    let userId, organizationId, email

    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()

    if (user?.id) {
      // Authenticated path — ignore client-supplied ids entirely
      const { data: profile } = await admin
        .from('user_profiles')
        .select('organization_id, email')
        .eq('id', user.id)
        .single()
      userId = user.id
      organizationId = profile?.organization_id
      email = profile?.email || user.email
    } else {
      // No session yet (new signup, email confirmation pending).
      // Verify server-side that bodyOrgId is owned by bodyUserId.
      if (!bodyUserId || !bodyOrgId) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }
      const { data: orgCheck } = await admin
        .from('organizations')
        .select('id, owner_id')
        .eq('id', bodyOrgId)
        .single()
      if (!orgCheck || orgCheck.owner_id !== bodyUserId) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }
      userId = bodyUserId
      organizationId = bodyOrgId
      email = bodyEmail
    }

    if (!organizationId) {
      return Response.json({ error: 'No organization found for this user' }, { status: 400 })
    }

    const pkg = getPackageById(packageId)
    if (!pkg) {
      return Response.json({ error: 'Invalid package' }, { status: 400 })
    }

    const stripe = getStripe()

    // Check if organization already has a Stripe customer
    const { data: org } = await admin
      .from('organizations')
      .select('stripe_customer_id')
      .eq('id', organizationId)
      .single()

    let customerId = org?.stripe_customer_id

    // Create Stripe customer if not exists
    if (!customerId) {
      const customer = await stripe.customers.create({
        email,
        metadata: {
          organization_id: organizationId,
          user_id: userId,
        },
      })
      customerId = customer.id

      // Save customer ID to organization
      await admin
        .from('organizations')
        .update({ stripe_customer_id: customerId })
        .eq('id', organizationId)
    }

    // Build the base URL for redirects
    const origin = request.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || ''

    // Create checkout session
    const sessionParams = {
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `At The Roc - ${pkg.name} Plan`,
              description: `${pkg.users} internal users, ${pkg.features[0]}`,
            },
            unit_amount: pkg.price,
            recurring: { interval: pkg.interval },
          },
          quantity: 1,
        },
      ],
      subscription_data: {
        trial_period_days: 14,
        metadata: {
          organization_id: organizationId,
          user_id: userId,
          package_id: pkg.id,
        },
      },
      success_url: `${origin}/register/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/register/cancelled?package=${pkg.id}`,
      metadata: {
        organization_id: organizationId,
        user_id: userId,
        package_id: pkg.id,
      },
    }

    // Use existing Stripe price ID if configured in env, otherwise use price_data
    const envPriceKey = `STRIPE_PRICE_${pkg.id.toUpperCase()}`
    const stripePriceId = process.env[envPriceKey]
    if (stripePriceId) {
      sessionParams.line_items = [
        {
          price: stripePriceId,
          quantity: 1,
        },
      ]
    }

    const session = await stripe.checkout.sessions.create(sessionParams)

    return Response.json({ url: session.url, sessionId: session.id })
  } catch (err) {
    console.error('Stripe checkout error:', err)
    return Response.json(
      { error: err.message || 'Failed to create checkout session' },
      { status: 500 }
    )
  }
}
