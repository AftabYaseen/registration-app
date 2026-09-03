import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function PATCH(request, { params }) {
  try {
    const { id } = await params
    const body = await request.json()

    // Check authentication
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()
    
    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Fetch current profile to compare email and enforce role hierarchy
    const { data: existing } = await adminClient
      .from('user_profiles')
      .select('email, role')
      .eq('id', id)
      .single()

    // Only super_admin can modify another super_admin
    if (existing?.role === 'super_admin' && profile.role !== 'super_admin') {
      return Response.json({ error: 'Forbidden — cannot modify a super admin account' }, { status: 403 })
    }

    // Update profile
    const updateData = {
      updated_at: new Date().toISOString()
    }

    if (body.email) updateData.email = body.email
    if (body.first_name) updateData.first_name = body.first_name
    if (body.last_name) updateData.last_name = body.last_name
    if (body.phone !== undefined) updateData.phone = body.phone
    if (body.company !== undefined) updateData.company = body.company
    if (body.job_title !== undefined) updateData.job_title = body.job_title

    const { data, error } = await adminClient
      .from('user_profiles')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Error updating admin:', error)
      return Response.json({ error: error.message }, { status: 500 })
    }

    // Update auth email if it actually changed
    if (body.email && body.email !== existing?.email) {
      await adminClient.auth.admin.updateUserById(id, {
        email: body.email
      })
    }

    return Response.json({ data })
  } catch (err) {
    console.error('API error:', err)
    return Response.json({ error: 'Internal server error: ' + err.message }, { status: 500 })
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params

    // Check authentication
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()
    
    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Prevent deleting yourself
    if (id === user.id) {
      return Response.json({ error: 'Cannot delete your own account' }, { status: 400 })
    }

    // Only super_admin can delete another super_admin
    const { data: targetProfile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', id)
      .single()

    if (targetProfile?.role === 'super_admin' && profile.role !== 'super_admin') {
      return Response.json({ error: 'Forbidden — cannot delete a super admin account' }, { status: 403 })
    }

    // Delete profile
    const { error: deleteProfileError } = await adminClient
      .from('user_profiles')
      .delete()
      .eq('id', id)

    if (deleteProfileError) {
      console.error('Error deleting profile:', deleteProfileError)
      return Response.json({ error: deleteProfileError.message }, { status: 500 })
    }

    // Delete auth user
    const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(id)

    if (deleteAuthError) {
      console.error('Error deleting auth user:', deleteAuthError)
      // Continue anyway as profile is already deleted
    }

    return Response.json({ success: true })
  } catch (err) {
    console.error('API error:', err)
    return Response.json({ error: 'Internal server error: ' + err.message }, { status: 500 })
  }
}
