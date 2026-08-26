import { createHmac, createHash } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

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

    // Load registrations with ticket type and event info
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

    const nonPending = registrations.filter(r => r.payment_status !== 'pending_payment')
    if (nonPending.length > 0) {
      return Response.json({ error: 'Some registrations are not awaiting payment' }, { status: 400 })
    }

    const eventId = registrations[0].event_id
    if (registrations.some(r => r.event_id !== eventId)) {
      return Response.json({ error: 'All registrations must be for the same event' }, { status: 400 })
    }

    // Resolve organizer's Authorize.net credentials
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
      .select('authnet_api_login_id, authnet_transaction_key')
      .eq('id', creatorProfile.organization_id)
      .single()

    if (!org?.authnet_api_login_id || !org?.authnet_transaction_key) {
      return Response.json({ error: 'Organizer has not set up Authorize.net yet' }, { status: 400 })
    }

    // Calculate totals
    const event = registrations[0].event
    const taxEnabled = event?.tax_enabled && (parseFloat(event?.tax_rate) || 0) > 0
    const taxRate = taxEnabled ? parseFloat(event.tax_rate) / 100 : 0

    const subtotal = registrations.reduce((sum, reg) => {
      return sum + (Number(reg.total_amount) || 0)
    }, 0)

    const taxAmount = taxEnabled ? Math.round(subtotal * taxRate * 100) / 100 : 0
    const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100

    // Build line items for Authorize.net (informational; the transaction `amount` is authoritative)
    const lineItems = registrations.map((reg, i) => ({
      lineItem: {
        itemId: String(i + 1),
        name: (reg.ticket_type?.name || 'Ticket').substring(0, 31),
        description: (event?.title || 'Event').substring(0, 255),
        // Use total_amount as quantity-1 line so the displayed price matches the discount-adjusted total
        quantity: '1',
        unitPrice: String((Number(reg.total_amount) || 0).toFixed(2))
      }
    }))

    const origin = new URL(request.url).origin
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || origin

    // Deterministic 20-char invoice number: SHA-256 of all registration IDs
    // Stored on every registration so the POST webhook can look all of them up
    const invoiceNum = createHash('sha256')
      .update(registrationIds.join(','))
      .digest('hex')
      .substring(0, 20)

    // Create Authorize.net Accept Hosted payment page
    const isProduction = process.env.AUTHORIZENET_ENV === 'production'
    const endpoint = isProduction
      ? 'https://api.authorize.net/xml/v1/request.api'
      : 'https://apitest.authorize.net/xml/v1/request.api'

    const hostedPaymentRequest = {
      getHostedPaymentPageRequest: {
        merchantAuthentication: {
          name: org.authnet_api_login_id,
          transactionKey: org.authnet_transaction_key
        },
        transactionRequest: {
          transactionType: 'authCaptureTransaction',
          amount: String(totalAmount.toFixed(2)),
          order: {
            invoiceNumber: invoiceNum,
            description: `${event?.title || 'Event'} Registration`.substring(0, 255)
          },
          lineItems: { lineItem: lineItems.map(l => l.lineItem) },
          tax: taxEnabled ? {
            amount: String(taxAmount.toFixed(2)),
            name: event.tax_label || 'Tax',
            description: `${event.tax_label || 'Tax'} at ${event.tax_rate}%`
          } : undefined,
          customer: {
            email: user.email
          }
        },
        hostedPaymentSettings: {
          setting: [
            {
              settingName: 'hostedPaymentReturnOptions',
              settingValue: JSON.stringify({
                showReceipt: true,
                url: (() => {
                  // Sign the return URL so the GET webhook can't be called without
                  // going through Authorize.net's hosted payment page first.
                  const secret = process.env.AUTHORIZENET_WEBHOOK_SECRET || process.env.NEXTAUTH_SECRET || ''
                  const sig = createHmac('sha256', secret).update(registrationIds.join(',')).digest('hex')
                  return `${appUrl}/api/authorizenet/webhook?registration_ids=${registrationIds.join(',')}&event_id=${eventId}&sig=${sig}`
                })(),
                urlText: 'Return to Event',
                cancelUrl: `${appUrl}/e/${eventId}?payment=cancelled`,
                cancelUrlText: 'Cancel Payment'
              })
            },
            {
              settingName: 'hostedPaymentButtonOptions',
              settingValue: JSON.stringify({ text: 'Pay Now' })
            },
            {
              settingName: 'hostedPaymentOrderOptions',
              settingValue: JSON.stringify({ show: true, merchantName: event?.title || 'Event Registration' })
            },
            {
              settingName: 'hostedPaymentPaymentOptions',
              settingValue: JSON.stringify({ cardCodeRequired: true, showCreditCard: true, showBankAccount: false })
            },
            {
              settingName: 'hostedPaymentSecurityOptions',
              settingValue: JSON.stringify({ captcha: false })
            },
            {
              settingName: 'hostedPaymentStyleOptions',
              settingValue: JSON.stringify({ bgColor: 'blue' })
            },
            {
              settingName: 'hostedPaymentCustomerOptions',
              settingValue: JSON.stringify({ showEmail: true, requiredEmail: true, addPaymentProfile: false })
            }
          ]
        }
      }
    }

    const anetRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(hostedPaymentRequest)
    })

    const anetText = await anetRes.text()

    // Parse response
    const tokenMatch = anetText.match(/<token>([^<]+)<\/token>/)
    const resultMatch = anetText.match(/<resultCode>(\w+)<\/resultCode>/)
    const resultCode = resultMatch ? resultMatch[1] : null

    if (resultCode !== 'Ok' || !tokenMatch) {
      const msgMatch = anetText.match(/<text>([^<]+)<\/text>/)
      const errMsg = msgMatch ? msgMatch[1] : 'Failed to create payment page'
      console.error('Authorize.net hosted page error:', anetText.substring(0, 500))
      return Response.json({ error: errMsg }, { status: 500 })
    }

    const token = tokenMatch[1]

    // Build the redirect URL to Authorize.net's hosted form
    const hostedFormUrl = isProduction
      ? 'https://accept.authorize.net/payment/payment'
      : 'https://test.authorize.net/payment/payment'

    // Store invoice number and token on registrations so the POST webhook can
    // look up all registrations by invoice number and confirm them all at once
    await admin
      .from('registrations')
      .update({ authnet_invoice_num: invoiceNum, authnet_payment_token: token })
      .in('id', registrationIds)

    return Response.json({
      url: `${hostedFormUrl}?token=${token}`,
      token
    })
  } catch (err) {
    console.error('Authorize.net checkout error:', err)
    return Response.json({ error: err.message || 'Failed to create checkout' }, { status: 500 })
  }
}
