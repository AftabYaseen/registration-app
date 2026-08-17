'use client'

import { useState, useEffect, useContext } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useSiteSettingsContext } from '@/components/ColorProvider'

// Site logo hook. Prefers the value coming from the SiteSettings
// context (which was populated server-side in app/layout.js) so the
// first render already has the logo. Falls back to fetching client-
// side if the context isn't set (legacy callers / orphan usage).
export function useSiteLogo() {
  const ctx = useSiteSettingsContext()
  const [logo, setLogo] = useState(ctx?.logo ?? null)
  const [loading, setLoading] = useState(ctx?.logo == null && ctx == null)

  useEffect(() => {
    if (ctx?.logo !== undefined) {
      setLogo(ctx.logo)
      setLoading(false)
      return
    }
    // Fallback: no context provided, do the legacy fetch.
    let cancelled = false
    ;(async () => {
      try {
        const supabase = createClient()
        const { data } = await supabase
          .from('site_settings')
          .select('logo_url')
          .maybeSingle()
        if (!cancelled && data?.logo_url) setLogo(data.logo_url)
      } catch (err) {
        if (!cancelled) console.error('Failed to fetch site logo:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [ctx?.logo])

  return { logo, loading }
}

// Organization-logo hook is unchanged — orgs aren't pre-fetched
// server-side because they're per-event / per-user, not global.
export function useOrganizationLogo(organizationId) {
  const [logo, setLogo] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!organizationId) {
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const supabase = createClient()
        const { data } = await supabase
          .from('organizations')
          .select('logo_url')
          .eq('id', organizationId)
          .single()
        if (!cancelled && data?.logo_url) setLogo(data.logo_url)
      } catch (err) {
        if (!cancelled) console.error('Failed to fetch organization logo:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [organizationId])

  return { logo, loading }
}
