'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useSiteSettingsContext } from '@/components/ColorProvider'

// Site colors hook. Prefers the value coming from the SiteSettings
// context (populated server-side in app/layout.js) so the first
// render already has the correct colors and there's no FOUC.
export function useSiteColors() {
  const ctx = useSiteSettingsContext()
  const [colors, setColors] = useState(ctx?.colors ?? {
    primary: '#22C55E',
    secondary: '#EAB308',
    accent: '#991B1B'
  })
  const [loading, setLoading] = useState(ctx == null)

  useEffect(() => {
    if (ctx?.colors) {
      setColors(ctx.colors)
      setLoading(false)
      return
    }
    // Fallback: no context, legacy fetch
    let cancelled = false
    ;(async () => {
      try {
        const supabase = createClient()
        const { data } = await supabase
          .from('site_settings')
          .select('primary_color, secondary_color, accent_color')
          .maybeSingle()
        if (!cancelled && data) {
          setColors({
            primary: data.primary_color || '#22C55E',
            secondary: data.secondary_color || '#EAB308',
            accent: data.accent_color || '#991B1B'
          })
        }
      } catch (err) {
        if (!cancelled) console.error('Error fetching site colors:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [ctx?.colors])

  return { colors, loading }
}

// Helper to broadcast a color change from settings pages so live
// listeners (ColorProvider) refresh without a page reload.
export function triggerColorUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('siteColorsUpdated'))
  }
}
