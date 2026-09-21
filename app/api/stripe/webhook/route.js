import { getStripe } from '@/lib/stripe/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { getPackageById } from '@/lib/stripe/packages'
import { sendConfirmationEmail } from '@/lib/email/send'

// Disable body parsing — Stripe needs the raw body for signature verification
export const runtime = 'nodejs'

export async function POST(request) {
  const stripe = getStripe()
  const admin = createAdminClient()
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  let event

  try {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
    if (!webhookSecret) {
      console.error('STRIPE_WEBHOOK_SECRET is not set — refusing unverified webhook')
      return Response.json({ error: 'Webhook secret not configured' }, { status: 500 })
    }
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message)
    return Response.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object

        // --- Ticket purchase checkout (Stripe Connect) ---
        if (session.metadata?.registration_ids) {
          const regIds = session.metadata.registration_ids.split(',').filter(Boolean)
          if (regIds.length > 0) {
            // Update registrations to confirmed + paid
            await admin
              .from('registrations')
              .update({
                status: 'confirmed',
                payment_status: 'paid',
                stripe_checkout_session_id: session.id
              })
              .in('id', regIds)

            // Best-effort: send confirmation email for the first registration
            try {
              const { data: regs } = await admin
                .from('registrations')
                .select(`
                  *,
                  event:events(id, title, start_date, end_date, venue_name, venue_city, venue_country, is_virtual, virtual_platform),
                  ticket_type:ticket_types(id, name, price)
                `)
                .in('id', regIds)
                .limit(1)

              if (regs?.length > 0) {
                const reg = regs[0]
                const userId = session.metadata?.user_id
                const { data: profile } = await admin
                  .from('user_profiles')
                  .select('email')
                  .eq('id', userId)
                  .single()

                const recipient = profile?.email || session.customer_email
                if (recipient) {
                  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://attheroc.com'
                  await sendConfirmationEmail({
                    to: recipient,
                    registration: reg,
                    event: reg.event,
                    ticketType: reg.ticket_type,
                    appUrl
                  })
                }
              }
            } catch (emailErr) {
              console.error('[webhook] confirmation email failed:', emailErr)
            }
          }
          break
        }

        // --- Extra active event slot add-on ---
        if (session.metadata?.addon_type === 'extra_event_slot') {
          const orgId = session.metadata?.organization_id
          if (orgId) {
            // Increment purchased_event_slots atomically via rpc, or fallback to read-increment-write
            const { data: org } = await admin
              .from('organizations')
              .select('purchased_event_slots')
              .eq('id', orgId)
              .single()

            await admin
              .from('organizations')
              .update({
                purchased_event_slots: (org?.purchased_event_slots ?? 0) + 1,
                updated_at: new Date().toISOString(),
              })
              .eq('id', orgId)
          }
          break
        }

        // --- Subscription checkout (organizer plan purchase) ---
        const orgId = session.metadata?.organization_id
        const packageId = session.metadata?.package_id

        if (orgId && session.subscription) {
          const pkg = getPackageById(packageId)
          const activeEventLimit = pkg?.id === 'custom' ? 999
            : pkg?.id === 'expanded'     ? 25
            : pkg?.id === 'professional' ? 10
            : pkg?.id === 'growth'       ? 3
            : 1 // starter and default

          await admin
            .from('organizations')
            .update({
              stripe_subscription_id: session.subscription,
              subscription_status: 'trialing',
              subscription_plan: packageId || 'starter',
              max_events: pkg?.maxEvents || 5,
              max_active_events: activeEventLimit,
              max_attendees_per_event: pkg?.maxAttendeesPerEvent || 100,
              max_team_members: pkg?.maxTeamMembers || 5,
              updated_at: new Date().toISOString(),
            })
            .eq('id', orgId)
        }
        break
      }

      // --- Stripe Connect account updates ---
      case 'account.updated': {
        const account = event.data.object
        if (account.id && account.id.startsWith('acct_')) {
          const onboardingComplete = account.charges_enabled && account.payouts_enabled
          await admin
            .from('organizations')
            .update({
              stripe_onboarding_complete: onboardingComplete,
              updated_at: new Date().toISOString()
            })
            .eq('stripe_account_id', account.id)
        }
        break
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object
        const orgId = subscription.metadata?.organization_id

        if (orgId) {
          const statusMap = {
            active: 'active',
            trialing: 'trialing',
            past_due: 'past_due',
            canceled: 'canceled',
            unpaid: 'unpaid',
            incomplete: 'incomplete',
            incomplete_expired: 'incomplete_expired',
          }

          await admin
            .from('organizations')
            .update({
              subscription_status: statusMap[subscription.status] || subscription.status,
              subscription_start_date: subscription.current_period_start
                ? new Date(subscription.current_period_start * 1000).toISOString()
                : null,
              subscription_end_date: subscription.current_period_end
                ? new Date(subscription.current_period_end * 1000).toISOString()
                : null,
              trial_ends_at: subscription.trial_end
                ? new Date(subscription.trial_end * 1000).toISOString()
                : null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', orgId)
        }
        break
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object
        const orgId = subscription.metadata?.organization_id

        if (orgId) {
          await admin
            .from('organizations')
            .update({
              subscription_status: 'canceled',
              updated_at: new Date().toISOString(),
            })
            .eq('id', orgId)
        }
        break
      }

      case 'invoice.paid': {
        const invoice = event.data.object
        const subscriptionId = invoice.subscription

        if (subscriptionId) {
          // Find org by subscription ID
          const { data: org } = await admin
            .from('organizations')
            .select('id')
            .eq('stripe_subscription_id', subscriptionId)
            .single()

          if (org) {
            // Record payment in subscription_history
            await admin.from('subscription_history').insert({
              organization_id: org.id,
              plan: invoice.lines?.data?.[0]?.metadata?.package_id || 'starter',
              status: 'active',
              amount: invoice.amount_paid / 100,
              currency: invoice.currency || 'usd',
              billing_period_start: invoice.period_start
                ? new Date(invoice.period_start * 1000).toISOString()
                : null,
              billing_period_end: invoice.period_end
                ? new Date(invoice.period_end * 1000).toISOString()
                : null,
              stripe_invoice_id: invoice.id,
              stripe_payment_intent_id: invoice.payment_intent,
              paid_at: new Date().toISOString(),
            })
          }
        }
        break
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object
        const subscriptionId = invoice.subscription

        if (subscriptionId) {
          const { data: org } = await admin
            .from('organizations')
            .select('id')
            .eq('stripe_subscription_id', subscriptionId)
            .single()

          if (org) {
            await admin
              .from('organizations')
              .update({
                subscription_status: 'past_due',
                updated_at: new Date().toISOString(),
              })
              .eq('id', org.id)
          }
        }
        break
      }
    }

    return Response.json({ received: true })
  } catch (err) {
    console.error('Webhook handler error:', err)
    return Response.json({ error: 'Webhook handler failed' }, { status: 500 })
  }
}
