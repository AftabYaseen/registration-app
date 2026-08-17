import { getStripe } from '@/lib/stripe/client'
import { getPackageById } from '@/lib/stripe/packages'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request) {
  try {
    const body = await request.json()
    const { packageId, organizationId, userId, email } = body

    if (!packageId || !organizationId || !userId || !email) {
      return Response.json(
        { error: 'Missing required fields: packageId, organizationId, userId, email' },
        { status: 400 }
      )
    }

    const pkg = getPackageById(packageId)
    if (!pkg) {
      return Response.json({ error: 'Invalid package' }, { status: 400 })
    }

    const stripe = getStripe()
    const admin = createAdminClient()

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
