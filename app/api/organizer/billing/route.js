import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const ORGANIZER_ROLES = ['organizer', 'admin', 'super_admin']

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

    if (!profile || !ORGANIZER_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (!profile.organization_id) {
      return Response.json({ error: 'No organization found' }, { status: 400 })
    }

    const billingColumns = 'subscription_plan, subscription_status, max_active_events, purchased_event_slots, trial_ends_at, subscription_end_date, billing_source, card_last4, cancel_at_period_end, past_due_since, anet_payment_profile_id'
    let orgRes = await admin
      .from('organizations')
      .select(billingColumns)
      .eq('id', profile.organization_id)
      .single()
    if (orgRes.error) {
      orgRes = await admin
        .from('organizations')
        .select('subscription_plan, subscription_status, max_active_events, purchased_event_slots, trial_ends_at, subscription_end_date')
        .eq('id', profile.organization_id)
        .single()
    }

    const [activeEventsRes] = await Promise.all([
      admin
        .from('events')
        .select('id, title, start_date, status')
        .eq('created_by', user.id)
        .eq('status', 'registration_open')
        .order('start_date', { ascending: true })
    ])

    const org = orgRes.data || {}
    const activeEvents = activeEventsRes.data || []

    const maxActive = (org.max_active_events ?? 1) + (org.purchased_event_slots ?? 0)

    return Response.json({
      plan: org.subscription_plan || 'starter',
      status: org.subscription_status || 'inactive',
      includedSlots: org.max_active_events ?? 1,
      purchasedSlots: org.purchased_event_slots ?? 0,
      totalSlots: maxActive,
      activeEvents,
      activeCount: activeEvents.length,
      trialEndsAt: org.trial_ends_at,
      subscriptionEndsAt: org.subscription_end_date,
      billingSource: org.billing_source || null,
      cardLast4: org.card_last4 || null,
      cancelAtPeriodEnd: Boolean(org.cancel_at_period_end),
      pastDueSince: org.past_due_since || null,
      hasCard: Boolean(org.anet_payment_profile_id),
    })
  } catch (err) {
    console.error('Billing API error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
