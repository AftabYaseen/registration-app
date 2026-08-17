import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export async function POST(request) {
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

    if (!profile || profile.role !== 'organizer') {
      return Response.json({ error: 'Only organizers can connect payment processors' }, { status: 403 })
    }
    if (!profile.organization_id) {
      return Response.json({ error: 'No organization found' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const apiLoginId = (body.api_login_id || '').trim()
    const transactionKey = (body.transaction_key || '').trim()

    if (!apiLoginId || !transactionKey) {
      return Response.json({ error: 'API Login ID and Transaction Key are required' }, { status: 400 })
    }

    // Validate the credentials by making a test API call to Authorize.net
    const isProduction = process.env.AUTHORIZENET_ENV === 'production'
    const endpoint = isProduction
      ? 'https://api.authorize.net/xml/v1/request.api'
      : 'https://apitest.authorize.net/xml/v1/request.api'

    const testRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authenticateTestRequest: {
          merchantAuthentication: {
            name: apiLoginId,
            transactionKey: transactionKey
          }
        }
      })
    })

    const testText = await testRes.text()
    // Authorize.net returns XML with BOM sometimes, parse carefully
    const resultMatch = testText.match(/<resultCode>(\w+)<\/resultCode>/)
    const resultCode = resultMatch ? resultMatch[1] : null

    if (resultCode !== 'Ok') {
      const msgMatch = testText.match(/<text>([^<]+)<\/text>/)
      const errMsg = msgMatch ? msgMatch[1] : 'Invalid credentials'
      return Response.json({ error: `Authorize.net rejected the credentials: ${errMsg}` }, { status: 400 })
    }

    // Save credentials to the organization
    const { error: updateError } = await admin
      .from('organizations')
      .update({
        payment_processor: 'authorizenet',
        authnet_api_login_id: apiLoginId,
        authnet_transaction_key: transactionKey,
        updated_at: new Date().toISOString()
      })
      .eq('id', profile.organization_id)

    if (updateError) {
      console.error('Failed to save Authorize.net credentials:', updateError)
      return Response.json({
        error: 'Failed to save credentials. Run: ALTER TABLE organizations ADD COLUMN payment_processor text DEFAULT \'stripe\', ADD COLUMN authnet_api_login_id text, ADD COLUMN authnet_transaction_key text;'
      }, { status: 500 })
    }

    return Response.json({ success: true, message: 'Authorize.net connected successfully' })
  } catch (err) {
    console.error('Authorize.net connect error:', err)
    return Response.json({ error: err.message || 'Failed to connect' }, { status: 500 })
  }
}
