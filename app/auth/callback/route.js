import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const origin = requestUrl.origin

  if (code) {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      
      if (error) {
        console.error('Auth callback error:', error)
        return NextResponse.redirect(`${origin}/login?error=auth_failed`)
      }

      if (data?.user) {
        // Check if profile exists
        const { data: profile, error: profileError } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('id', data.user.id)
          .maybeSingle()

        if (profileError) {
          console.error('Profile query error:', profileError)
        }

        // No profile yet — send the user to /profile/setup where they
        // pick their role and fill in name/details. Profile row is
        // created there with the chosen role.
        if (!profile) {
          return NextResponse.redirect(`${origin}/profile/setup?new=true`)
        }

        // Profile exists but incomplete
        if (!profile.first_name || !profile.last_name) {
          return NextResponse.redirect(`${origin}/profile/setup`)
        }

        // Profile complete - redirect to dashboard
        return NextResponse.redirect(`${origin}/dashboard`)
      }
    } catch (err) {
      console.error('Exception in auth callback:', err)
      return NextResponse.redirect(`${origin}/login?error=callback_failed`)
    }
  }

  return NextResponse.redirect(`${origin}/login`)
}