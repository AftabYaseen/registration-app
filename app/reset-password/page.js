'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [status, setStatus] = useState('idle') // idle | ready | loading | success | error | expired
  const [message, setMessage] = useState('')

  // Supabase puts the recovery session in the URL hash (#access_token=...&type=recovery).
  // The client library exchanges it automatically on mount if the session isn't already set.
  useEffect(() => {
    const supabase = createClient()

    // Listen for the PASSWORD_RECOVERY event — fired when Supabase detects
    // a recovery token in the URL hash and establishes a temporary session.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setStatus('ready')
      }
    })

    // If the URL has no hash (user navigated here directly), show an error.
    // Deferred to avoid calling setState synchronously within the effect body.
    if (!window.location.hash.includes('access_token')) {
      setTimeout(() => {
        setStatus('expired')
        setMessage('This link is missing or has expired. Request a new password-reset email.')
      }, 0)
    }

    return () => subscription.unsubscribe()
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage('')

    if (password.length < 8) {
      setMessage('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setMessage('Passwords do not match.')
      return
    }

    setStatus('loading')
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password })

    if (error) {
      setStatus('ready')
      setMessage(error.message || 'Could not update password. The link may have expired.')
    } else {
      setStatus('success')
    }
  }

  // ── States ───────────────────────────────────────────────────────────────

  if (status === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50 px-4">
        <div className="card max-w-md w-full p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
            <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Password updated</h1>
          <p className="text-gray-600 mb-6">You can now sign in with your new password.</p>
          <button onClick={() => router.push('/login')} className="btn-primary w-full">
            Go to sign in
          </button>
        </div>
      </div>
    )
  }

  if (status === 'expired') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50 px-4">
        <div className="card max-w-md w-full p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 bg-red-100 rounded-full flex items-center justify-center">
            <svg className="w-7 h-7 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Link expired</h1>
          <p className="text-gray-600 mb-6">{message}</p>
          <button onClick={() => router.push('/login')} className="btn-outline w-full">
            Back to sign in
          </button>
        </div>
      </div>
    )
  }

  // ── Form ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50 px-4">
      <div className="card max-w-md w-full p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Set new password</h1>
        <p className="text-gray-500 text-sm mb-6">Choose a strong password for your account.</p>

        {status === 'idle' && (
          <div className="flex items-center gap-2 text-gray-500 text-sm mb-4">
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            Verifying reset link…
          </div>
        )}

        {message && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 mb-4">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              New password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              minLength={8}
              required
              disabled={status === 'idle' || status === 'loading'}
              className="input w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Confirm new password
            </label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter your new password"
              minLength={8}
              required
              disabled={status === 'idle' || status === 'loading'}
              className="input w-full"
            />
          </div>

          <button
            type="submit"
            disabled={status !== 'ready'}
            className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {status === 'loading' ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </div>
    </div>
  )
}
