import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// DELETE /api/gdpr/delete — permanently delete the current user's account and data
export async function DELETE() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()

    // Anonymise registrations (keep records for financial reporting but strip PII)
    await adminClient
      .from('registrations')
      .update({
        attendee_info: { deleted: true }
      })
      .eq('user_id', user.id)

    // Delete user profile
    await adminClient.from('user_profiles').delete().eq('id', user.id)

    // Delete the auth account — this revokes all sessions
    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(user.id)
    if (deleteErr) {
      console.error('Auth delete error:', deleteErr)
      return Response.json({ error: 'Failed to delete account: ' + deleteErr.message }, { status: 500 })
    }

    return Response.json({ success: true, message: 'Account and personal data deleted.' })
  } catch (err) {
    console.error('GDPR delete error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
