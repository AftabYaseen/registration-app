import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request) {
  try {
    // Verify the caller is authenticated
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const {
      companyName,
      businessType,
      logoUrl,
      userId
    } = await request.json()

    // Only allow a user to create an org for themselves
    if (userId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Create a Supabase admin client to bypass RLS
    const supabase = createAdminClient()

    // Generate organization slug
    const slug = companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      + '-' + Math.random().toString(36).substring(2, 7)

    // Create organization (this bypasses RLS with service role)
    const { data: orgData, error: orgError } = await supabase
      .from('organizations')
      .insert({
        name: companyName,
        slug: slug,
        business_type: businessType,
        logo_url: logoUrl,
        subscription_status: 'trialing',
        subscription_plan: 'free',
        trial_ends_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        created_by: userId
      })
      .select()
      .single()

    if (orgError) {
      console.error('Organization creation error:', orgError)
      return NextResponse.json(
        { error: orgError.message },
        { status: 500 }
      )
    }

    // Auto-confirm user email so they can login immediately
    const { error: confirmError } = await supabase.auth.admin.updateUserById(
      userId,
      { email_confirm: true }
    )

    if (confirmError) {
      console.error('Email confirmation error:', confirmError)
      // Don't fail the request, just log the error
    }

    return NextResponse.json({ organization: orgData })

  } catch (error) {
    console.error('API error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create organization' },
      { status: 500 }
    )
  }
}
