'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

// Shared site-settings context. Layout fetches the initial values on
// the server and passes them in as `initial`, so hooks that consume
// this context get the right values on the very first render — no
// flash, no fetch-on-mount loading state.
const SiteSettingsContext = createContext({
  logo: null,
  colors: { primary: '#22C55E', secondary: '#EAB308', accent: '#991B1B' }
})

export function useSiteSettingsContext() {
  return useContext(SiteSettingsContext)
}

export default function ColorProvider({ initial, children }) {
  const [logo, setLogo] = useState(initial?.logo ?? null)
  const [colors, setColors] = useState(initial?.colors ?? {
    primary: '#22C55E',
    secondary: '#EAB308',
    accent: '#991B1B'
  })

  // Apply CSS variables on mount. The layout also injects a <style>
  // tag in <head> with these same values, so the first paint is
  // already correct — this useEffect handles updates after the user
  // edits the site settings without reloading.
  useEffect(() => {
    document.documentElement.style.setProperty('--color-primary', colors.primary)
    document.documentElement.style.setProperty('--color-secondary', colors.secondary)
    document.documentElement.style.setProperty('--color-accent', colors.accent)
  }, [colors])

  // Listen for color update events from /admin/site-settings so colors
  // change without a hard reload.
  useEffect(() => {
    const refetch = async () => {
      try {
        const supabase = createClient()
        const { data } = await supabase
          .from('site_settings')
          .select('logo_url, primary_color, secondary_color, accent_color')
          .maybeSingle()
        if (!data) return
        setLogo(data.logo_url || null)
        setColors({
          primary: data.primary_color || '#22C55E',
          secondary: data.secondary_color || '#EAB308',
          accent: data.accent_color || '#991B1B'
        })
      } catch {
        // swallow — keep the current values
      }
    }

    window.addEventListener('siteColorsUpdated', refetch)
    return () => window.removeEventListener('siteColorsUpdated', refetch)
  }, [])

  return (
    <SiteSettingsContext.Provider value={{ logo, colors }}>
      {children}
    </SiteSettingsContext.Provider>
  )
}
