import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { chooseCard, savedCards } from '@/lib/authorizenet/client'
import { appUrlFrom } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  const appUrl = appUrlFrom(request)
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.redirect(`${appUrl}/login?redirectTo=/organizer/billing`)

    const admin = createAdminClient()
    const { data: profile } = await admin.from('user_profiles').select('organization_id').eq('id', user.id).single()
    if (!profile?.organization_id) return Response.redirect(`${appUrl}/organizer/billing`)

    const { data: org } = await admin
      .from('organizations')
      .select('anet_customer_profile_id')
      .eq('id', profile.organization_id)
      .single()
    if (org?.anet_customer_profile_id) {
      const card = chooseCard(await savedCards(org.anet_customer_profile_id))
      await admin.from('organizations').update({
        anet_payment_profile_id: card?.paymentProfileId || null,
        card_last4: card?.last4 || null,
        updated_at: new Date().toISOString(),
      }).eq('id', profile.organization_id)
    }
  } catch (err) {
    console.error('[billing card return]', err instanceof Error ? err.message : 'failed')
  }
  return Response.redirect(`${appUrl}/organizer/billing?card=updated`)
}
