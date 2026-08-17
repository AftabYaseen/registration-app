import { createAdminClient } from '@/lib/supabase/admin'
import { sendConfirmationEmail } from '@/lib/email/send'

// GET handler — called when user returns from Authorize.net Accept Hosted
// after successful payment. Confirms registrations and redirects to confirmation page.
export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const registrationIds = (searchParams.get('registration_ids') || '').split(',').filter(Boolean)
  const eventId = searchParams.get('event_id')

  if (!registrationIds.length) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
    return Response.redirect(`${appUrl}/dashboard`)
  }

  const admin = createAdminClient()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin

  try {
    // Mark registrations as confirmed and paid
    const { error: updateError } = await admin
      .from('registrations')
      .update({
        status: 'confirmed',
        payment_status: 'paid',
        updated_at: new Date().toISOString()
      })
      .in('id', registrationIds)
      .eq('payment_status', 'pending_payment')

    if (updateError) {
      console.error('Authorize.net registration update error:', updateError)
    }

    // Send confirmation email
    try {
      const { data: reg } = await admin
        .from('registrations')
        .select('*, ticket_type:ticket_types(*)')
        .eq('id', registrationIds[0])
        .single()

      if (reg) {
        const { data: event } = await admin
          .from('events')
          .select('id, title, start_date, end_date, venue_name, venue_city, venue_country, is_virtual, virtual_platform')
          .eq('id', reg.event_id)
          .single()

        const { data: userProfile } = await admin
          .from('user_profiles')
          .select('email')
          .eq('id', reg.user_id)
          .single()

        if (userProfile?.email && event) {
          await sendConfirmationEmail({
            to: userProfile.email,
            registration: reg,
            event,
            ticketType: reg.ticket_type,
            appUrl
          })
        }
      }
    } catch (emailErr) {
      console.error('[authorizenet] confirmation email failed:', emailErr)
    }

    return Response.redirect(`${appUrl}/registrations/${registrationIds[0]}/confirmation?payment=success`)
  } catch (err) {
    console.error('Authorize.net webhook error:', err)
    return Response.redirect(`${appUrl}/e/${eventId || ''}?payment=error`)
  }
}

// POST handler — called by Authorize.net Silent Post / Webhook notification
export async function POST(request) {
  try {
    const body = await request.text()

    // Authorize.net sends form-encoded data for Silent Post
    const params = new URLSearchParams(body)
    const responseCode = params.get('x_response_code')
    const transId = params.get('x_trans_id')
    const invoiceNum = params.get('x_invoice_num')

    // x_response_code: 1 = approved, 2 = declined, 3 = error
    if (responseCode !== '1') {
      console.log('Authorize.net non-approved transaction:', responseCode, transId)
      return Response.json({ received: true })
    }

    // If we have an invoice number (registration ID), confirm it
    if (invoiceNum) {
      const admin = createAdminClient()
      await admin
        .from('registrations')
        .update({
          status: 'confirmed',
          payment_status: 'paid',
          updated_at: new Date().toISOString()
        })
        .eq('id', invoiceNum)
        .eq('payment_status', 'pending_payment')
    }

    return Response.json({ received: true })
  } catch (err) {
    console.error('Authorize.net POST webhook error:', err)
    return Response.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
