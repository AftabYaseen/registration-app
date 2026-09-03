import { createClient } from '@supabase/supabase-js'
import { unstable_cache } from 'next/cache'

const DEFAULTS = {
  logo: null,
  colors: {
    primary: '#22C55E',
    secondary: '#EAB308',
    accent: '#991B1B'
  }
}

async function fetchSiteSettings() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) return DEFAULTS

  try {
    const supabase = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false }
    })
    const { data, error } = await supabase
      .from('site_settings')
      .select('logo_url, primary_color, secondary_color, accent_color')
      .maybeSingle()

    if (error || !data) return DEFAULTS

    const hexColor = /^#[0-9a-fA-F]{3,6}$/
    const safe = (val, fallback) => (val && hexColor.test(val) ? val : fallback)

    return {
      logo: data.logo_url || null,
      colors: {
        primary: safe(data.primary_color, DEFAULTS.colors.primary),
        secondary: safe(data.secondary_color, DEFAULTS.colors.secondary),
        accent: safe(data.accent_color, DEFAULTS.colors.accent)
      }
    }
  } catch (err) {
    console.error('[site-settings] fetch failed, falling back to defaults:', err)
    return DEFAULTS
  }
}

// Cache for 5 minutes — avoids hitting DB on every single page render.
// Revalidated when admin updates settings (call revalidateTag('site-settings')).
export const getSiteSettings = unstable_cache(
  fetchSiteSettings,
  ['site-settings'],
  { revalidate: 300, tags: ['site-settings'] }
)
