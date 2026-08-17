import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()

    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || profile.role !== 'super_admin') {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const q = (searchParams.get('q') || '').trim()

    if (q.length < 2) {
      return Response.json({ organizers: [] })
    }

    // Search user_profiles for organizers matching the query, then join with
    // auth.users via the admin client to get their email addresses.
    const { data: profiles, error } = await adminClient
      .from('user_profiles')
      .select('id, first_name, last_name, company_name')
      .eq('role', 'organizer')
      .or(
        `first_name.ilike.%${q}%,last_name.ilike.%${q}%,company_name.ilike.%${q}%`
      )
      .limit(10)

    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }

    if (!profiles || profiles.length === 0) {
      // Also try matching against auth emails
      const { data: authUsers } = await adminClient.auth.admin.listUsers({ perPage: 500 })
      const emailMatches = (authUsers?.users || []).filter(u =>
        u.email?.toLowerCase().includes(q.toLowerCase())
      ).map(u => u.id)

      if (emailMatches.length === 0) return Response.json({ organizers: [] })

      const { data: emailProfiles } = await adminClient
        .from('user_profiles')
        .select('id, first_name, last_name, company_name')
        .eq('role', 'organizer')
        .in('id', emailMatches)
        .limit(10)

      const userMap = Object.fromEntries(
        (authUsers?.users || []).map(u => [u.id, u.email])
      )
      return Response.json({
        organizers: (emailProfiles || []).map(p => ({
          id: p.id,
          name: [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Unnamed',
          company: p.company_name || null,
          email: userMap[p.id] || null,
        }))
      })
    }

    // Fetch emails for matched profiles
    const { data: authUsers } = await adminClient.auth.admin.listUsers({ perPage: 500 })
    const userMap = Object.fromEntries(
      (authUsers?.users || []).map(u => [u.id, u.email])
    )

    return Response.json({
      organizers: profiles.map(p => ({
        id: p.id,
        name: [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Unnamed',
        company: p.company_name || null,
        email: userMap[p.id] || null,
      }))
    })
  } catch (err) {
    console.error('Organizer search error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
