'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { getCurrentUser, updatePassword, signOut, getUserProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import { triggerColorUpdate } from '@/lib/hooks/useColors'

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-primary-50"><LoadingSpinner /></div>}>
      <SettingsContent />
    </Suspense>
  )
}

function SettingsContent() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [organization, setOrganization] = useState(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [logoFile, setLogoFile] = useState(null)
  const [logoPreview, setLogoPreview] = useState(null)
  const [siteColors, setSiteColors] = useState({
    primary_color: '#22C55E',
    secondary_color: '#EAB308',
    accent_color: '#991B1B'
  })
  const router = useRouter()
  const searchParams = useSearchParams()

  const [stripeStatus, setStripeStatus] = useState(null)
  const [stripeLoading, setStripeLoading] = useState(false)

  // Authorize.net state
  const [authnetStatus, setAuthnetStatus] = useState(null)
  const [authnetLoading, setAuthnetLoading] = useState(false)
  const [authnetError, setAuthnetError] = useState('')
  const [authnetForm, setAuthnetForm] = useState({ api_login_id: '', transaction_key: '' })
  const [processorChoice, setProcessorChoice] = useState('stripe') // 'stripe' or 'authorizenet'

  const [passwordForm, setPasswordForm] = useState({
    newPassword: '',
    confirmPassword: ''
  })

  const [notifications, setNotifications] = useState({
    email: true,
    eventReminders: true,
    marketing: false
  })

  const [privacy, setPrivacy] = useState({
    profileVisible: true,
    showEmail: false,
    showPhone: false
  })

  useEffect(() => {
    loadUser()
  }, [])

  const loadUser = async () => {
    try {
      const currentUser = await getCurrentUser()
      if (!currentUser) {
        router.push('/login')
        return
      }
      setUser(currentUser)

      // Load user profile
      const userProfile = await getUserProfile(currentUser.id)
      setProfile(userProfile)

      // Load organization if user has one
      if (userProfile?.organization_id) {
        const supabase = createClient()
        const { data: orgData } = await supabase
          .from('organizations')
          .select('*')
          .eq('id', userProfile.organization_id)
          .single()
        
        setOrganization(orgData)
        if (orgData?.logo_url) {
          setLogoPreview(orgData.logo_url)
        }
      }

      // Load payment processor status for organizers
      if (userProfile?.role === 'organizer') {
        try {
          const [stripeRes, authnetRes] = await Promise.all([
            fetch('/api/stripe/connect/status', { credentials: 'include' }),
            fetch('/api/authorizenet/status', { credentials: 'include' })
          ])
          if (stripeRes.ok) {
            const data = await stripeRes.json()
            setStripeStatus(data)
            if (data.connected || data.onboarding_complete) setProcessorChoice('stripe')
          }
          if (authnetRes.ok) {
            const data = await authnetRes.json()
            setAuthnetStatus(data)
            if (data.connected) setProcessorChoice('authorizenet')
          }
        } catch (e) {
          console.error('Payment status check failed:', e)
        }
      }

      // Load site settings colors if super admin
      if (userProfile?.role === 'super_admin') {
        const supabase = createClient()
        const { data: siteSettings } = await supabase
          .from('site_settings')
          .select('primary_color, secondary_color, accent_color, logo_url')
          .single()
        
        if (siteSettings) {
          setSiteColors({
            primary_color: siteSettings.primary_color || '#22C55E',
            secondary_color: siteSettings.secondary_color || '#EAB308',
            accent_color: siteSettings.accent_color || '#991B1B'
          })
          if (siteSettings.logo_url && !logoPreview) {
            setLogoPreview(siteSettings.logo_url)
          }
        }
      }
    } catch (err) {
      setError('Failed to load user data')
      console.error('User load error:', err)
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordInputChange = (e) => {
    const { name, value } = e.target
    setPasswordForm(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handlePasswordUpdate = async (e) => {
    e.preventDefault()
    setUpdating(true)
    setError('')
    setMessage('')

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('New passwords do not match')
      setUpdating(false)
      return
    }

    if (passwordForm.newPassword.length < 6) {
      setError('Password must be at least 6 characters long')
      setUpdating(false)
      return
    }

    try {
      await updatePassword(passwordForm.newPassword)
      setMessage('Password updated successfully!')
      setPasswordForm({ newPassword: '', confirmPassword: '' })
      setTimeout(() => setMessage(''), 3000)
    } catch (err) {
      setError('Failed to update password')
      console.error('Password update error:', err)
    } finally {
      setUpdating(false)
    }
  }

  const handleLogoSelect = (e) => {
    const file = e.target.files[0]
    if (file) {
      // Validate file size (max 2MB)
      if (file.size > 2 * 1024 * 1024) {
        setError('Logo file size must be less than 2MB')
        return
      }

      // Validate file type
      if (!file.type.startsWith('image/')) {
        setError('Please upload an image file')
        return
      }

      setLogoFile(file)
      
      // Create preview
      const reader = new FileReader()
      reader.onloadend = () => {
        setLogoPreview(reader.result)
      }
      reader.readAsDataURL(file)
      setError('')
    }
  }

  const handleLogoUpload = async () => {
    if (!logoFile) {
      setError('Please select a logo file first')
      return
    }

    setUpdating(true)
    setError('')
    setMessage('')

    try {
      const supabase = createClient()
      let bucketName = ''
      let updateTable = ''
      let updateId = ''

      // Determine which bucket and table to use based on user role
      if (profile?.role === 'super_admin') {
        bucketName = 'site-logos'
        // Upload logo and update site_settings table
        const fileExt = logoFile.name.split('.').pop()
        const fileName = `site-logo-${Date.now()}.${fileExt}`
        
        const { error: uploadError } = await supabase.storage
          .from(bucketName)
          .upload(fileName, logoFile, { upsert: true })

        if (uploadError) throw uploadError

        // Get public URL
        const { data: { publicUrl } } = supabase.storage
          .from(bucketName)
          .getPublicUrl(fileName)

        // Update site settings
        const { error: updateError } = await supabase
          .from('site_settings')
          .update({ 
            logo_url: publicUrl,
            updated_by: user.id,
            updated_at: new Date().toISOString()
          })
          .eq('id', (await supabase.from('site_settings').select('id').single()).data.id)

        if (updateError) throw updateError

        setMessage('Site logo uploaded successfully!')
        setLogoFile(null)
        setUpdating(false)
        setTimeout(() => setMessage(''), 3000)
        return
        
      } else if (profile?.role === 'organizer' && organization) {
        bucketName = 'organization-logos'
        updateTable = 'organizations'
        updateId = organization.id
      } else {
        setError('No organization found to update logo')
        setUpdating(false)
        return
      }

      // Upload logo
      const fileExt = logoFile.name.split('.').pop()
      const fileName = `${user.id}-${Date.now()}.${fileExt}`
      
      const { error: uploadError } = await supabase.storage
        .from(bucketName)
        .upload(fileName, logoFile, { upsert: true })

      if (uploadError) throw uploadError

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from(bucketName)
        .getPublicUrl(fileName)

      // Update organization logo if management
      if (updateTable && updateId) {
        const { error: updateError } = await supabase
          .from(updateTable)
          .update({ logo_url: publicUrl })
          .eq('id', updateId)

        if (updateError) throw updateError

        setOrganization({ ...organization, logo_url: publicUrl })
      }

      setMessage('Logo uploaded successfully!')
      setLogoFile(null)
      setTimeout(() => setMessage(''), 3000)
      
    } catch (err) {
      console.error('Logo upload error:', err)
      setError(err.message  || 'Failed to upload logo')
    } finally {
      setUpdating(false)
    }
  }

  const handleColorUpdate = async () => {
    setUpdating(true)
    setError('')
    setMessage('')

    try {
      console.log('Updating colors with:', siteColors)
      
      const response = await fetch('/api/admin/site-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(siteColors),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update colors')
      }

      const result = await response.json()
      console.log('Colors updated successfully:', result)

      // Wait a bit for the database to update
      await new Promise(resolve => setTimeout(resolve, 300))

      // Trigger color update event to refresh colors across the app
      triggerColorUpdate()

      setMessage('Site colors updated successfully!')
      setTimeout(() => setMessage(''), 5000)
    } catch (err) {
      console.error('Color update error:', err)
      setError(err.message || 'Failed to update colors')
    } finally {
      setUpdating(false)
    }
  }

  const handleSignOut = async () => {
    try {
      await signOut()
      router.push('/login')
    } catch (err) {
      setError('Failed to sign out')
      console.error('Sign out error:', err)
    }
  }

  const [stripeError, setStripeError] = useState('')

  const handleStripeConnect = async () => {
    setStripeLoading(true)
    setStripeError('')
    setError('')
    try {
      const res = await fetch('/api/stripe/connect/onboard', {
        method: 'POST',
        credentials: 'include'
      })
      const data = await res.json()
      console.log('Stripe onboard response:', res.status, data)
      if (!res.ok) throw new Error(data.error || 'Failed to start Stripe setup')
      if (!data.url) throw new Error('No redirect URL returned from Stripe')
      window.location.href = data.url
    } catch (err) {
      console.error('Stripe connect error:', err)
      setStripeError(err.message || 'Failed to connect Stripe')
      setStripeLoading(false)
    }
  }

  const handleAuthnetConnect = async () => {
    setAuthnetLoading(true)
    setAuthnetError('')
    try {
      const res = await fetch('/api/authorizenet/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(authnetForm)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to connect')
      setAuthnetStatus({ connected: true, api_login_id_masked: authnetForm.api_login_id.slice(0, 3) + '***' })
      setAuthnetForm({ api_login_id: '', transaction_key: '' })
      setMessage('Authorize.net connected successfully!')
      setTimeout(() => setMessage(''), 5000)
    } catch (err) {
      setAuthnetError(err.message)
    } finally {
      setAuthnetLoading(false)
    }
  }

  // Handle Stripe return/refresh from URL params
  useEffect(() => {
    const stripeParam = searchParams.get('stripe')
    if (stripeParam === 'return') {
      // Re-check status after returning from Stripe
      fetch('/api/stripe/connect/status', { credentials: 'include' })
        .then(r => r.json())
        .then(data => {
          setStripeStatus(data)
          if (data.onboarding_complete) {
            setMessage('Stripe account connected successfully!')
            setTimeout(() => setMessage(''), 5000)
          }
        })
        .catch(() => {})
      // Clean up URL
      router.replace('/settings', { scroll: false })
    } else if (stripeParam === 'refresh') {
      // Re-trigger onboarding
      handleStripeConnect()
      router.replace('/settings', { scroll: false })
    }
  }, [searchParams])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-primary-50">
        <LoadingSpinner />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-primary-50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Back Button */}
        <button
          onClick={() => router.back()}
          className="inline-flex items-center text-gray-600 hover:text-primary mb-6 transition-colors"
        >
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        {/* Settings Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100">
          <div className="px-8 py-6 border-b border-gray-200">
            <div className="flex items-center space-x-4">
              <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center shadow-lg">
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Account Settings</h1>
                <p className="text-gray-600">Manage your account security and preferences</p>
              </div>
            </div>
          </div>

          <div className="p-8 space-y-8">
            {/* Account Information */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Account Information</h2>
              <div className="bg-gray-50 rounded-xl p-6 border border-gray-200">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                    <p className="text-sm text-gray-900">{user?.email}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Account Created</label>
                    <p className="text-sm text-gray-900">
                      {user?.created_at ? new Date(user.created_at).toLocaleDateString('en-US', { 
                        year: 'numeric', 
                        month: 'long', 
                        day: 'numeric' 
                      }) : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email Verified</label>
                    {user?.email_confirmed_at ? (
                      <span className="inline-flex items-center text-sm text-primary-700">
                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center text-sm text-accent-700">
                        <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                        </svg>
                        Not Verified
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Logo Management - For Super Admin and Management */}
            {(profile?.role === 'super_admin' || profile?.role === 'organizer') && (
              <div className="border-t pt-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  {profile?.role === 'super_admin' ? 'Site Logo' : 'Organization Logo'}
                </h2>
                <p className="text-sm text-gray-600 mb-4">
                  {profile?.role === 'super_admin' 
                    ? 'This logo will appear on login, registration, and other public pages.'
                    : 'This logo will appear for your organization and your team members.'}
                </p>
                
                <div className="bg-gray-50 rounded-xl p-6 border border-gray-200">
                  <div className="flex items-center gap-6">
                    {/* Current Logo Preview */}
                    <div className="flex-shrink-0">
                      {logoPreview ? (
                        <img 
                          src={logoPreview} 
                          alt="Current logo" 
                          className="w-24 h-24 rounded-lg object-cover border-2 border-gray-200"
                        />
                      ) : (
                        <div className="w-24 h-24 rounded-lg bg-gray-200 flex items-center justify-center border-2 border-gray-300">
                          <svg className="w-12 h-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Upload Controls */}
                    <div className="flex-grow">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoSelect}
                        className="hidden"
                        id="logo-upload"
                      />
                      <label
                        htmlFor="logo-upload"
                        className="inline-flex items-center gap-2 px-4 py-2 border-2 border-primary text-primary rounded-lg cursor-pointer hover:bg-primary hover:text-white transition-colors font-medium"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        </svg>
                        Choose Logo
                      </label>
                      
                      {logoFile && (
                        <button
                          type="button"
                          onClick={handleLogoUpload}
                          disabled={updating}
                          className="ml-3 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors font-medium disabled:opacity-50"
                        >
                          {updating ? 'Uploading...' : 'Upload Logo'}
                        </button>
                      )}
                      
                      <p className="text-xs text-gray-500 mt-2">
                        PNG, JPG or GIF (max. 2MB)
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Payment Setup - For Organizers */}
            {profile?.role === 'organizer' && (
              <div className="border-t pt-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-2">Payment Setup</h2>
                <p className="text-sm text-gray-600 mb-4">
                  Connect your payment processor to accept payments for your event tickets.
                  Payments go directly to your account.
                </p>

                {/* Processor selector tabs */}
                <div className="flex gap-2 mb-4">
                  <button
                    onClick={() => setProcessorChoice('stripe')}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border-2 transition-all ${
                      processorChoice === 'stripe'
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.591-7.305z"/>
                    </svg>
                    Stripe
                    {stripeStatus?.onboarding_complete && <span className="w-2 h-2 bg-green-500 rounded-full" />}
                  </button>
                  <button
                    onClick={() => setProcessorChoice('authorizenet')}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border-2 transition-all ${
                      processorChoice === 'authorizenet'
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    Authorize.net / Chase
                    {authnetStatus?.connected && <span className="w-2 h-2 bg-green-500 rounded-full" />}
                  </button>
                </div>

                {/* Stripe section */}
                {processorChoice === 'stripe' && (
                  <div className="bg-gray-50 rounded-xl p-6 border border-gray-200">
                    {stripeStatus?.onboarding_complete ? (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                            <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">Stripe Connected</p>
                            <p className="text-sm text-gray-500">You can accept payments for your events</p>
                          </div>
                        </div>
                        <button
                          onClick={handleStripeConnect}
                          disabled={stripeLoading}
                          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
                        >
                          {stripeLoading ? 'Loading...' : 'Manage Stripe'}
                        </button>
                      </div>
                    ) : stripeStatus?.connected ? (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-xl bg-yellow-100 flex items-center justify-center">
                            <svg className="w-6 h-6 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                            </svg>
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">Setup Incomplete</p>
                            <p className="text-sm text-gray-500">Complete your Stripe account setup</p>
                          </div>
                        </div>
                        <button
                          onClick={handleStripeConnect}
                          disabled={stripeLoading}
                          className="px-5 py-2.5 text-sm font-semibold text-white bg-primary rounded-lg hover:bg-primary-600 transition-colors shadow-sm disabled:opacity-50"
                        >
                          {stripeLoading ? 'Loading...' : 'Complete Setup'}
                        </button>
                      </div>
                    ) : (
                      <div className="text-center py-4">
                        <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-indigo-100 flex items-center justify-center">
                          <svg className="w-8 h-8 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                          </svg>
                        </div>
                        <h3 className="text-base font-semibold text-gray-900 mb-1">Connect Stripe</h3>
                        <p className="text-sm text-gray-500 mb-5 max-w-sm mx-auto">
                          Connect your Stripe account to start collecting ticket payments with automatic payouts.
                        </p>
                        <button
                          onClick={handleStripeConnect}
                          disabled={stripeLoading}
                          className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-md hover:shadow-lg disabled:opacity-50"
                        >
                          {stripeLoading ? 'Connecting...' : (
                            <>
                              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                              </svg>
                              Connect Stripe Account
                            </>
                          )}
                        </button>
                      </div>
                    )}
                    {stripeError && (
                      <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-sm text-red-700 font-medium">Error: {stripeError}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Authorize.net section */}
                {processorChoice === 'authorizenet' && (
                  <div className="bg-gray-50 rounded-xl p-6 border border-gray-200">
                    {authnetStatus?.connected ? (
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                              <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900">Authorize.net Connected</p>
                              <p className="text-sm text-gray-500">API Login: {authnetStatus.api_login_id_masked}</p>
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-gray-500 mb-3">To update your credentials, enter new ones below:</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <input
                            type="text"
                            placeholder="New API Login ID"
                            value={authnetForm.api_login_id}
                            onChange={e => setAuthnetForm(f => ({ ...f, api_login_id: e.target.value }))}
                            className="input text-sm"
                          />
                          <input
                            type="password"
                            placeholder="New Transaction Key"
                            value={authnetForm.transaction_key}
                            onChange={e => setAuthnetForm(f => ({ ...f, transaction_key: e.target.value }))}
                            className="input text-sm"
                          />
                        </div>
                        {authnetForm.api_login_id && authnetForm.transaction_key && (
                          <button
                            onClick={handleAuthnetConnect}
                            disabled={authnetLoading}
                            className="mt-3 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                          >
                            {authnetLoading ? 'Updating...' : 'Update Credentials'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div>
                        <div className="text-center mb-5">
                          <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-blue-100 flex items-center justify-center">
                            <svg className="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                            </svg>
                          </div>
                          <h3 className="text-base font-semibold text-gray-900 mb-1">Connect Authorize.net / Chase</h3>
                          <p className="text-sm text-gray-500 max-w-md mx-auto">
                            Enter your Authorize.net API Login ID and Transaction Key from your Chase merchant account.
                            Find these in your Authorize.net dashboard under Account &gt; Settings &gt; API Credentials &amp; Keys.
                          </p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-lg mx-auto">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">API Login ID</label>
                            <input
                              type="text"
                              placeholder="e.g. 5KP3u95bQpv"
                              value={authnetForm.api_login_id}
                              onChange={e => setAuthnetForm(f => ({ ...f, api_login_id: e.target.value }))}
                              className="input"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Transaction Key</label>
                            <input
                              type="password"
                              placeholder="Enter transaction key"
                              value={authnetForm.transaction_key}
                              onChange={e => setAuthnetForm(f => ({ ...f, transaction_key: e.target.value }))}
                              className="input"
                            />
                          </div>
                        </div>
                        <div className="text-center mt-5">
                          <button
                            onClick={handleAuthnetConnect}
                            disabled={authnetLoading || !authnetForm.api_login_id || !authnetForm.transaction_key}
                            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-md hover:shadow-lg disabled:opacity-50"
                          >
                            {authnetLoading ? 'Verifying...' : 'Connect Authorize.net'}
                          </button>
                        </div>
                      </div>
                    )}
                    {authnetError && (
                      <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-sm text-red-700 font-medium">Error: {authnetError}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Color Customization - For Super Admin Only */}
            {profile?.role === 'super_admin' && (
              <div className="border-t pt-8">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Site Color Customization</h2>
                <p className="text-sm text-gray-600 mb-4">
                  Customize the color scheme of your application. Changes will be applied site-wide.
                </p>
                
                <div className="bg-gray-50 rounded-xl p-6 border border-gray-200">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    {/* Primary Color */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Primary Color
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={siteColors.primary_color}
                          onChange={(e) => setSiteColors({...siteColors, primary_color: e.target.value})}
                          className="h-12 w-20 rounded-lg border-2 border-gray-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={siteColors.primary_color}
                          onChange={(e) => setSiteColors({...siteColors, primary_color: e.target.value})}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm uppercase"
                          placeholder="#22C55E"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Main brand color</p>
                    </div>

                    {/* Secondary Color */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Secondary Color
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={siteColors.secondary_color}
                          onChange={(e) => setSiteColors({...siteColors, secondary_color: e.target.value})}
                          className="h-12 w-20 rounded-lg border-2 border-gray-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={siteColors.secondary_color}
                          onChange={(e) => setSiteColors({...siteColors, secondary_color: e.target.value})}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm uppercase"
                          placeholder="#EAB308"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Complementary color</p>
                    </div>

                    {/* Accent Color */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Accent Color
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={siteColors.accent_color}
                          onChange={(e) => setSiteColors({...siteColors, accent_color: e.target.value})}
                          className="h-12 w-20 rounded-lg border-2 border-gray-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={siteColors.accent_color}
                          onChange={(e) => setSiteColors({...siteColors, accent_color: e.target.value})}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm uppercase"
                          placeholder="#991B1B"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Highlight & alerts</p>
                    </div>
                  </div>

                  {/* Color Preview */}
                  <div className="border-t pt-4 mb-4">
                    <p className="text-sm font-medium text-gray-700 mb-3">Preview</p>
                    <div className="flex items-center gap-3">
                      <div 
                        className="w-16 h-16 rounded-lg shadow-md flex items-center justify-center text-white font-bold"
                        style={{ backgroundColor: siteColors.primary_color }}
                      >
                        P
                      </div>
                      <div 
                        className="w-16 h-16 rounded-lg shadow-md flex items-center justify-center text-white font-bold"
                        style={{ backgroundColor: siteColors.secondary_color }}
                      >
                        S
                      </div>
                      <div 
                        className="w-16 h-16 rounded-lg shadow-md flex items-center justify-center text-white font-bold"
                        style={{ backgroundColor: siteColors.accent_color }}
                      >
                        A
                      </div>
                    </div>
                  </div>

                  {/* Save Button */}
                  <button
                    type="button"
                    onClick={handleColorUpdate}
                    disabled={updating}
                    className="px-6 py-3 bg-gray-900 text-white rounded-lg font-medium hover:bg-gray-800 transition-colors shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {updating ? 'Updating...' : 'Save Color Changes'}
                  </button>
                </div>
              </div>
            )}

            {/* Password Update */}
            <div className="border-t pt-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Change Password</h2>
              <form onSubmit={handlePasswordUpdate} className="space-y-4 max-w-md">
                <div>
                  <label className="label">New Password</label>
                  <input
                    type="password"
                    name="newPassword"
                    value={passwordForm.newPassword}
                    onChange={handlePasswordInputChange}
                    required
                    minLength={6}
                    className="input"
                    placeholder="Enter new password"
                  />
                </div>

                <div>
                  <label className="label">Confirm New Password</label>
                  <input
                    type="password"
                    name="confirmPassword"
                    value={passwordForm.confirmPassword}
                    onChange={handlePasswordInputChange}
                    required
                    minLength={6}
                    className="input"
                    placeholder="Confirm new password"
                  />
                </div>

                <button
                  type="submit"
                  disabled={updating}
                  className="px-6 py-3 bg-primary text-white rounded-lg font-medium hover:bg-primary-600 transition-colors shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {updating ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>

            {/* Notifications Settings */}
            <div className="border-t pt-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Notification Preferences</h2>
              <div className="space-y-4">
                <label className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                  <div>
                    <div className="font-medium text-gray-900">Email Notifications</div>
                    <div className="text-sm text-gray-600">Receive updates about events and registrations</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.email}
                    onChange={(e) => setNotifications({...notifications, email: e.target.checked})}
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                </label>

                <label className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                  <div>
                    <div className="font-medium text-gray-900">Event Reminders</div>
                    <div className="text-sm text-gray-600">Get reminded about upcoming events</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.eventReminders}
                    onChange={(e) => setNotifications({...notifications, eventReminders: e.target.checked})}
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                </label>

                <label className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                  <div>
                    <div className="font-medium text-gray-900">Marketing Emails</div>
                    <div className="text-sm text-gray-600">Receive promotional content and special offers</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.marketing}
                    onChange={(e) => setNotifications({...notifications, marketing: e.target.checked})}
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                </label>
              </div>
            </div>

            {/* Privacy Settings */}
            <div className="border-t pt-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Privacy Settings</h2>
              <div className="space-y-4">
                <label className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                  <div>
                    <div className="font-medium text-gray-900">Profile Visibility</div>
                    <div className="text-sm text-gray-600">Allow other attendees to see your profile</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={privacy.profileVisible}
                    onChange={(e) => setPrivacy({...privacy, profileVisible: e.target.checked})}
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                </label>

                <label className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                  <div>
                    <div className="font-medium text-gray-900">Show Email</div>
                    <div className="text-sm text-gray-600">Display email on your public profile</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={privacy.showEmail}
                    onChange={(e) => setPrivacy({...privacy, showEmail: e.target.checked})}
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                </label>

                <label className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                  <div>
                    <div className="font-medium text-gray-900">Show Phone</div>
                    <div className="text-sm text-gray-600">Display phone number on your public profile</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={privacy.showPhone}
                    onChange={(e) => setPrivacy({...privacy, showPhone: e.target.checked})}
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                </label>
              </div>
            </div>

            {/* Messages */}
            {message && (
              <div className="bg-primary-50 border-l-4 border-primary rounded-lg p-4">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-primary mr-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <p className="text-sm text-primary-800 font-medium">{message}</p>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-accent-50 border-l-4 border-accent rounded-lg p-4">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-accent mr-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                  <p className="text-sm text-accent-800 font-medium">{error}</p>
                </div>
              </div>
            )}

            {/* GDPR & Privacy */}
            <div className="border-t pt-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Data & Privacy</h2>
              <div className="space-y-4">
                <div className="bg-gray-50 rounded-xl p-5 border border-gray-200 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-0.5">Download My Data</h3>
                    <p className="text-sm text-gray-600">Export a copy of your personal data and registration history as a JSON file.</p>
                  </div>
                  <a
                    href="/api/gdpr/export"
                    download
                    className="flex-shrink-0 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-700 transition-colors"
                  >
                    Export Data
                  </a>
                </div>

                <div className="bg-red-50 rounded-xl p-5 border border-red-200 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-red-900 mb-0.5">Delete My Account</h3>
                    <p className="text-sm text-red-700">Permanently delete your account and all personal data. This cannot be undone.</p>
                  </div>
                  <button
                    onClick={async () => {
                      if (!window.confirm('Are you sure? This will permanently delete your account and all personal data. This cannot be undone.')) return
                      try {
                        const res = await fetch('/api/gdpr/delete', { method: 'DELETE', credentials: 'include' })
                        const data = await res.json()
                        if (!res.ok) throw new Error(data.error)
                        window.location.href = '/login?deleted=1'
                      } catch (err) {
                        setError(err.message || 'Failed to delete account')
                      }
                    }}
                    className="flex-shrink-0 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
                  >
                    Delete Account
                  </button>
                </div>
              </div>
            </div>

            {/* Danger Zone */}
            <div className="border-t pt-8">
              <h2 className="text-lg font-semibold text-accent-900 mb-4">Danger Zone</h2>
              <div className="bg-accent-50 border-2 border-accent-200 rounded-xl p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-accent-900 mb-1">Sign Out</h3>
                    <p className="text-sm text-accent-700">Sign out of your account on this device</p>
                  </div>
                  <button
                    onClick={handleSignOut}
                    className="px-6 py-3 bg-accent text-white rounded-lg font-medium hover:bg-accent-dark transition-colors shadow-md hover:shadow-lg"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}