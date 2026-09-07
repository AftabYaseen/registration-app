'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { signInWithProvider } from '@/lib/auth/client'
import { useSiteLogo } from '@/lib/hooks/useLogo'
import Link from 'next/link'

function LoginForm() {
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [expiredLink, setExpiredLink] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendNote, setResendNote] = useState('')
  const [socialLoading, setSocialLoading] = useState(null)
  const { logo: siteLogo } = useSiteLogo()
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const redirecting = useRef(false)

  const redirectAfterLogin = async (userId) => {
    if (redirecting.current) return
    redirecting.current = true
    setLoading(true)

    const { data: profile } = await supabase
      .from('user_profiles')
      .select('first_name')
      .eq('id', userId)
      .maybeSingle()

    if (!profile || !profile.first_name) {
      router.replace('/profile/setup')
    } else {
      router.replace('/dashboard')
    }
  }

  useEffect(() => {
    // Check for any auth errors. These come back in TWO places:
    // - searchParams (?error=...) — generic signup callback failures
    // - URL hash (#error_code=otp_expired&...) — Supabase email link
    //   issues, e.g. the link expired or Gmail pre-fetched it.
    const errorParam = searchParams.get('error')
    if (errorParam) {
      setError('Authentication failed. Please try again.')
    }

    if (typeof window !== 'undefined' && window.location.hash) {
      const hash = window.location.hash.replace(/^#/, '')
      const params = new URLSearchParams(hash)
      const code = params.get('error_code')
      const desc = params.get('error_description') || ''
      if (code === 'otp_expired') {
        setExpiredLink(true)
        setError('Your email confirmation link has expired or was already used.')
      } else if (code) {
        setError(decodeURIComponent(desc.replace(/\+/g, ' ')) || 'Authentication failed.')
      }
    }

    // If user is already logged in, redirect them away from login page
    async function checkExistingSession() {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        await redirectAfterLogin(session.user.id)
        return true
      }
      return false
    }

    checkExistingSession().then((redirected) => {
      if (redirected) return
      setLoading(false)
    })

    // Listen for auth state changes (e.g. after form login or OAuth return)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        await redirectAfterLogin(session.user.id)
      }
    })

    return () => subscription.unsubscribe()
  }, [router, supabase, searchParams])

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    setError('')
  }

  // Triggered by the "Resend verification email" button shown when an
  // email confirmation link has expired. Uses Supabase's built-in
  // resend method, which respects the same custom-SMTP config you've
  // already set up.
  const handleResend = async () => {
    setResendNote('')
    if (!formData.email) {
      setResendNote('Please type your email address in the field below first, then click resend.')
      return
    }
    setResending(true)
    try {
      const base =
        process.env.NEXT_PUBLIC_APP_URL ||
        (typeof window !== 'undefined' ? window.location.origin : '')
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: formData.email,
        options: {
          emailRedirectTo: base ? `${base.replace(/\/$/, '')}/auth/callback` : undefined
        }
      })
      if (resendError) {
        setResendNote(resendError.message || 'Could not resend — try again in a minute.')
      } else {
        setResendNote('Done — check your inbox for a fresh link.')
        setExpiredLink(false)
      }
    } catch (err) {
      setResendNote('Network error — try again.')
    } finally {
      setResending(false)
    }
  }

  const handleSocialLogin = async (provider) => {
    setSocialLoading(provider)
    setError('')
    try {
      await signInWithProvider(provider)
      // signInWithOAuth redirects the browser — no further action needed here
    } catch (err) {
      setError(err.message || `Failed to sign in with ${provider}`)
      setSocialLoading(null)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password
      })

      if (signInError) {
        // Surface a more helpful message for the "not confirmed" case so
        // users know exactly what to do next.
        if (
          signInError.message?.toLowerCase().includes('email not confirmed') ||
          signInError.message?.toLowerCase().includes('email_not_confirmed')
        ) {
          setError('Your email address is not yet confirmed. Check your inbox for the verification link, or use the resend link below.')
          setExpiredLink(true)
          return
        }
        throw signInError
      }

      // Auth state change listener will handle redirect
    } catch (err) {
      console.error('Login error:', err)
      setError(err.message || 'Invalid email or password')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-100 flex items-center justify-center">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-primary-50 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative elements */}
      <div className="absolute top-20 left-10 w-72 h-72 bg-primary-200 rounded-full opacity-20 blur-3xl"></div>
      <div className="absolute bottom-20 right-10 w-96 h-96 bg-secondary-200 rounded-full opacity-20 blur-3xl"></div>
      <div className="w-full max-w-md relative z-10">
        {/* Header with Logo */}
        <div className="text-center mb-6">
          <Link href="/" className="inline-block group">
            {siteLogo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={siteLogo}
                alt="Site Logo"
                className="w-16 h-16 mx-auto rounded-2xl object-cover shadow-md group-hover:shadow-lg transition-shadow"
              />
            ) : (
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-primary-500 via-secondary-500 to-accent-500 flex items-center justify-center shadow-md group-hover:shadow-lg transition-shadow">
                <svg className="w-9 h-9 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                </svg>
              </div>
            )}
            <h1 className="mt-3 text-3xl font-bold text-primary">At The Roc</h1>
          </Link>
          <p className="mt-1 text-sm text-gray-600">Welcome back — sign in to continue</p>
        </div>
        {/* Card Container */}
        <form className="bg-white rounded-2xl shadow-xl p-7 border border-gray-100" onSubmit={handleSubmit}>
          {/* Error Alert */}
          {error && (
            <div role="alert" aria-live="assertive" className="mb-6 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
              <p>{error}</p>
              {expiredLink && (
                <div className="mt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending}
                    className="self-start text-xs font-semibold text-primary hover:text-primary-600 hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {resending ? 'Sending…' : 'Resend verification email →'}
                  </button>
                  {resendNote && (
                    <p className={`text-xs ${resendNote.startsWith('Please type') ? 'text-amber-700' : 'text-gray-600'}`}>{resendNote}</p>
                  )}
                </div>
              )}
            </div>
          )}
          {/* Email Input */}
          <div className="mb-4">
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
              Email address
            </label>
            <input
              id="email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="you@example.com"
              required
              autoComplete="email"
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-gray-700 placeholder-gray-400"
            />
          </div>
          {/* Password Input */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <Link href="/reset-password" className="text-xs text-primary hover:text-primary-600 hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                placeholder="Enter your password"
                required
                autoComplete="current-password"
                className="w-full px-4 py-2.5 pr-11 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-gray-700 placeholder-gray-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
              >
                {showPassword ? (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268-2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268-2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
          {/* Sign In Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary-600 text-white font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary/30"
          >
            {loading ? (
              <>
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Signing in...
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                </svg>
                Sign In
              </>
            )}
          </button>
          {/* Social Login Divider */}
          <div className="mt-6 flex items-center gap-3">
            <div className="flex-1 h-px bg-gray-200"></div>
            <span className="text-xs text-gray-400 font-medium">or continue with</span>
            <div className="flex-1 h-px bg-gray-200"></div>
          </div>

          {/* Social Buttons */}
          <div className="mt-4">
            <button
              type="button"
              onClick={() => handleSocialLogin('google')}
              disabled={!!socialLoading}
              className="w-full flex items-center justify-center gap-3 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {socialLoading === 'google' ? (
                <svg className="animate-spin h-4 w-4 text-gray-500" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
              )}
              Continue with Google
            </button>
          </div>

          {/* Create Account Link */}
          <div className="mt-6 text-center">
            <p className="text-sm text-gray-600">
              Don&apos;t have an account?{' '}
              <Link href="/register" className="text-primary font-semibold hover:text-primary-600 hover:underline">
                Create one
              </Link>
            </p>
          </div>
        </form>
        {/* Footer Text */}
        <div className="mt-6 text-center text-xs text-gray-500">
          <p>By signing in, you agree to our</p>
          <p className="mt-1">
            <Link href="/terms" className="hover:text-primary underline">Terms of Service</Link>
            {' & '}
            <Link href="/privacy" className="hover:text-primary underline">Privacy Policy</Link>
          </p>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-100 flex items-center justify-center">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  )
}