import { getStripe } from '@/lib/stripe/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

// $15/month per additional active event slot
const EXTRA_SLOT_PRICE_CENTS = 1500

export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = createAdminClient()

    const { data: profile } = await admin
      .from('user_profiles')
      .select('organization_id, email')
      .eq('id', user.id)
      .single()

    if (!profile?.organization_id) {
      return Response.json({ error: 'No organization found for this user' }, { status: 400 })
    }

    const { data: org } = await admin
      .from('organizations')
      .select('stripe_customer_id, stripe_subscription_id')
      .eq('id', profile.organization_id)
      .single()

    if (!org?.stripe_subscription_id) {
      return Response.json({ error: 'No active subscription found. Please subscribe first.' }, { status: 400 })
    }

    const stripe = getStripe()
    const origin = request.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || ''

    let customerId = org.stripe_customer_id
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: profile.email || user.email,
        metadata: { organization_id: profile.organization_id, user_id: user.id },
      })
      customerId = customer.id
      await admin
        .from('organizations')
        .update({ stripe_customer_id: customerId })
        .eq('id', profile.organization_id)
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'At The Roc — Extra Active Event Slot',
              description: 'Run one additional event open for registration at the same time.',
            },
            unit_amount: EXTRA_SLOT_PRICE_CENTS,
            recurring: { interval: 'month' },
          },
          quantity: 1,
        },
      ],
      subscription_data: {
        metadata: {
          organization_id: profile.organization_id,
          user_id: user.id,
          addon_type: 'extra_event_slot',
        },
      },
      success_url: `${origin}/organizer/billing?slot_added=1`,
      cancel_url: `${origin}/organizer/billing?slot_cancelled=1`,
      metadata: {
        organization_id: profile.organization_id,
        user_id: user.id,
        addon_type: 'extra_event_slot',
      },
    })

    return Response.json({ url: session.url })
  } catch (err) {
    console.error('Add event slot checkout error:', err)
    return Response.json({ error: err.message || 'Failed to create checkout session' }, { status: 500 })
  }
}
