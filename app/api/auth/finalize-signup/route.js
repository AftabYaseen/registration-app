import { createClient } from '@supabase/supabase-js'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// POST /api/auth/finalize-signup
//
// Called by /register after supabase.auth.signUp succeeds. Does the
// post-signup work that the browser can't do safely because
// auth.signUp may return without a session (when email confirmation
// is required), so a browser-side INSERT into user_profiles runs as
// anonymous and gets blocked by RLS.
//
// Body shape:
//   {
//     user_id,                 // returned by signUp
//     profile: { ...row },     // first_name, last_name, role, etc.
//     organization?: { companyName, businessType, logoUrl }  // management only
//   }
//
// We verify the user_id actually exists in auth.users and was created
// in the last 10 minutes — so this endpoint can't be used to overwrite
// someone else's profile.
//
// Returns: { profile, organization?, autoConfirmed }
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const userId = body.user_id
    const profileInput = body.profile || {}
    const orgInput = body.organization || null

    if (!userId) {
      return Response.json({ error: 'Missing user_id' }, { status: 400 })
    }

    const admin = createAdminClient()

    // Verify the auth user exists and was created very recently.
    const { data: authData, error: authError } = await admin.auth.admin.getUserById(userId)
    if (authError || !authData?.user) {
      return Response.json({ error: 'User not found' }, { status: 404 })
    }
    const createdAtMs = new Date(authData.user.created_at).getTime()
    if (Date.now() - createdAtMs > 10 * 60 * 1000) {
      return Response.json({ error: 'User is too old to finalize' }, { status: 403 })
    }

    // 1. Create organization if requested (management role)
    let organization = null
    if (orgInput && orgInput.companyName) {
      const slug = (orgInput.companyName || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') + '-' + Math.random().toString(36).slice(2, 7)

      const { data: orgData, error: orgError } = await admin
        .from('organizations')
        .insert({
          name: orgInput.companyName,
          slug,
          business_type: orgInput.businessType || null,
          logo_url: orgInput.logoUrl || null,
          subscription_status: 'trialing',
          subscription_plan: 'free',
          trial_ends_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
          created_by: userId
        })
        .select()
        .single()

      if (orgError) {
        console.error('Org insert error:', orgError)
        return Response.json({ error: orgError.message }, { status: 500 })
      }
      organization = orgData
    }

    // 2. Upsert the user profile with service role (bypasses RLS).
    // Try the full payload first; if a column doesn't exist in this
    // project's schema, drop the optional fields and retry minimal.
    const full = {
      id: userId,
      email: authData.user.email,
      first_name: profileInput.first_name || null,
      last_name: profileInput.last_name || null,
      phone: profileInput.phone || null,
      company: profileInput.company || (orgInput?.companyName || null),
      job_title: profileInput.job_title || null,
      bio: profileInput.bio || null,
      role: ['attendee', 'organizer'].includes(profileInput.role) ? profileInput.role : 'attendee',
      organization_id: organization?.id || profileInput.organization_id || null,
      is_organization_owner: profileInput.is_organization_owner || false,
      is_active: true,
      updated_at: new Date().toISOString()
    }

    let { data: profile, error: upsertError } = await admin
      .from('user_profiles')
      .upsert(full, { onConflict: 'id' })
      .select()
      .single()

    if (upsertError) {
      console.warn('Profile upsert (full) failed, retrying minimal:', upsertError.message)
      const minimal = {
        id: userId,
        email: authData.user.email,
        first_name: profileInput.first_name || null,
        last_name: profileInput.last_name || null,
        role: ['attendee', 'organizer'].includes(profileInput.role) ? profileInput.role : 'attendee',
        organization_id: organization?.id || null,
        is_organization_owner: profileInput.is_organization_owner || false,
        is_active: true
      }
      const retry = await admin
        .from('user_profiles')
        .upsert(minimal, { onConflict: 'id' })
        .select()
        .single()
      if (retry.error) {
        console.error('Profile upsert (minimal) also failed:', retry.error)
        return Response.json({ error: retry.error.message }, { status: 500 })
      }
      profile = retry.data
    }

    return Response.json({ profile, organization })
  } catch (err) {
    console.error('finalize-signup error:', err)
    return Response.json({ error: err.message || 'Internal error' }, { status: 500 })
  }
}
