import { getStripe } from '@/lib/stripe/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { calculatePlatformFee } from '@/lib/stripe/connect'

export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const registrationIds = body.registration_ids
    if (!Array.isArray(registrationIds) || registrationIds.length === 0) {
      return Response.json({ error: 'Missing registration_ids' }, { status: 400 })
    }

    const admin = createAdminClient()

    // Load registrations with ticket type and event info (including tax settings)
    const { data: registrations, error: regError } = await admin
      .from('registrations')
      .select(`
        id, event_id, ticket_type_id, quantity, total_amount, payment_status,
        ticket_type:ticket_types(id, name, price),
        event:events(id, title, created_by, tax_enabled, tax_rate, tax_label)
      `)
      .in('id', registrationIds)
      .eq('user_id', user.id)

    if (regError || !registrations?.length) {
      return Response.json({ error: 'Registrations not found' }, { status: 404 })
    }

    // Verify all registrations are pending_payment
    const nonPending = registrations.filter(r => r.payment_status !== 'pending_payment')
    if (nonPending.length > 0) {
      return Response.json({ error: 'Some registrations are not awaiting payment' }, { status: 400 })
    }

    // All registrations should be for the same event
    const eventId = registrations[0].event_id
    if (registrations.some(r => r.event_id !== eventId)) {
      return Response.json({ error: 'All registrations must be for the same event' }, { status: 400 })
    }

    // Resolve organizer's connected Stripe account
    const createdBy = registrations[0].event?.created_by
    if (!createdBy) {
      return Response.json({ error: 'Event creator not found' }, { status: 400 })
    }

    const { data: creatorProfile } = await admin
      .from('user_profiles')
      .select('organization_id')
      .eq('id', createdBy)
      .single()

    if (!creatorProfile?.organization_id) {
      return Response.json({ error: 'Organizer has no organization' }, { status: 400 })
    }

    const { data: org } = await admin
      .from('organizations')
      .select('stripe_account_id, stripe_onboarding_complete')
      .eq('id', creatorProfile.organization_id)
      .single()

    if (!org?.stripe_account_id || !org.stripe_onboarding_complete) {
      return Response.json({ error: 'Organizer has not set up payments yet' }, { status: 400 })
    }

    // Build Stripe Checkout line items
    // IMPORTANT: use total_amount (already discount-adjusted) not ticket_type.price
    const event = registrations[0].event
    const taxEnabled = event?.tax_enabled && (parseFloat(event?.tax_rate) || 0) > 0
    const taxRate = taxEnabled ? parseFloat(event.tax_rate) / 100 : 0
    const taxLabel = event?.tax_label || 'Tax'

    const lineItems = registrations.map(reg => ({
      price_data: {
        currency: 'usd',
        product_data: {
          name: `${reg.ticket_type?.name || 'Ticket'} - ${reg.event?.title || 'Event'}`,
        },
        // Use total_amount (discount already applied) as a single quantity-1 line
        // so the Stripe charge matches what the user was shown.
        unit_amount: Math.round((Number(reg.total_amount) || 0) * 100),
      },
      quantity: 1,
    }))

    // Subtotal is the sum of the discounted total_amounts
    const subtotalCents = registrations.reduce((sum, reg) => {
      return sum + Math.round((Number(reg.total_amount) || 0) * 100)
    }, 0)

    // Add tax line item if applicable
    if (taxEnabled) {
      const taxAmountCents = Math.round(subtotalCents * taxRate)
      lineItems.push({
        price_data: {
          currency: 'usd',
          product_data: { name: `${taxLabel} (${event.tax_rate}%)` },
          unit_amount: taxAmountCents,
        },
        quantity: 1,
      })
    }

    const totalAmountCents = taxEnabled
      ? subtotalCents + Math.round(subtotalCents * taxRate)
      : subtotalCents

    const platformFee = calculatePlatformFee(totalAmountCents)

    const origin = new URL(request.url).origin
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || origin

    const stripe = getStripe()

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: lineItems,
      payment_intent_data: {
        application_fee_amount: platformFee,
        transfer_data: {
          destination: org.stripe_account_id,
        },
      },
      metadata: {
        registration_ids: registrationIds.join(','),
        event_id: eventId,
        user_id: user.id,
      },
      success_url: `${appUrl}/registrations/${registrations[0].id}/confirmation?payment=success`,
      cancel_url: `${appUrl}/e/${eventId}?payment=cancelled`,
      customer_email: user.email,
    })

    // Save checkout session ID on registrations
    await admin
      .from('registrations')
      .update({ stripe_checkout_session_id: session.id })
      .in('id', registrationIds)

    return Response.json({ url: session.url })
  } catch (err) {
    console.error('Stripe Connect checkout error:', err)
    return Response.json({ error: err.message || 'Failed to create checkout' }, { status: 500 })
  }
}
