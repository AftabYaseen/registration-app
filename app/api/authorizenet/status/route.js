import { anetConfigured } from '@/lib/authorizenet/client'
import { createClient as createServerClient } from '@/lib/supabase/server'

export async function GET() {
  const serverClient = await createServerClient()
  const { data: { user } } = await serverClient.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  return Response.json({
    connected: anetConfigured(),
    platform: true,
    message: 'Ticket payments are processed by the platform Authorize.net account.',
  })
}
