import { createHmac, timingSafeEqual } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendConfirmationEmail } from '@/lib/email/send'

// GET handler — called when user returns from Authorize.net Accept Hosted
// after successful payment. The return URL is HMAC-signed by the checkout route
// so this cannot be called directly to forge a payment confirmation.
export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const registrationIds = (searchParams.get('registration_ids') || '').split(',').filter(Boolean)
  const eventId = searchParams.get('event_id')
  const sig = searchParams.get('sig') || ''

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin

  if (!registrationIds.length) {
    return Response.redirect(`${appUrl}/dashboard`)
  }

  // Verify the HMAC signature embedded by the checkout route.
  // Without a valid sig, anyone who knows a registration UUID could hit this URL
  // and mark a registration as paid without actually paying.
  const secret = process.env.AUTHORIZENET_WEBHOOK_SECRET || process.env.NEXTAUTH_SECRET || ''
  const expected = createHmac('sha256', secret).update(registrationIds.join(',')).digest('hex')
  const sigValid = sig.length === expected.length &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(expected))

  if (!sigValid) {
    console.warn('[authorizenet] GET webhook called with invalid sig — possible fraud attempt')
    return Response.redirect(`${appUrl}/e/${eventId || ''}?payment=error`)
  }

  const admin = createAdminClient()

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

    // Verify Authorize.net signature header (X-Anet-Signature: sha512=<hex>)
    // Only enforced when AUTHORIZENET_SIGNATURE_KEY is configured.
    const sigKey = process.env.AUTHORIZENET_SIGNATURE_KEY
    if (!sigKey) {
      console.error('[authorizenet] AUTHORIZENET_SIGNATURE_KEY not configured — rejecting POST webhook')
      return Response.json({ error: 'Webhook not configured' }, { status: 401 })
    }
    const sigHeader = request.headers.get('X-Anet-Signature') || ''
    const sigHex = sigHeader.startsWith('sha512=') ? sigHeader.slice(7) : ''
    const expected = createHmac('sha512', sigKey).update(body).digest('hex').toUpperCase()
    const actual   = sigHex.toUpperCase()
    if (!sigHex || actual.length !== expected.length ||
        !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) {
      console.warn('[authorizenet] POST webhook signature mismatch — ignoring')
      return Response.json({ received: true }, { status: 401 })
    }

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

    // Confirm all registrations that share this invoice number
    if (invoiceNum) {
      const admin = createAdminClient()
      await admin
        .from('registrations')
        .update({
          status: 'confirmed',
          payment_status: 'paid',
          updated_at: new Date().toISOString()
        })
        .eq('authnet_invoice_num', invoiceNum)
        .eq('payment_status', 'pending_payment')
    }

    return Response.json({ received: true })
  } catch (err) {
    console.error('Authorize.net POST webhook error:', err)
    return Response.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
