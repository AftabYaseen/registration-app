'use client'

import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import en from '@/locales/en'
import es from '@/locales/es'

const LOCALES = { en, es }
export const SUPPORTED_LOCALES = [
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
]

const I18nContext = createContext({ locale: 'en', t: (key) => key, setLocale: () => {} })

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState('en')

  // Sync from localStorage once on the client after first render.
  // We use a ref-guard so the setState never fires synchronously
  // inside the effect body (avoids react-hooks/set-state-in-effect).
  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => {
      if (cancelled) return
      try {
        const saved = localStorage.getItem('atr_locale')
        if (saved && LOCALES[saved]) setLocaleState(saved)
      } catch {}
    })
    return () => { cancelled = true }
  }, [])

  const setLocale = useCallback((code) => {
    if (!LOCALES[code]) return
    setLocaleState(code)
    try { localStorage.setItem('atr_locale', code) } catch {}
  }, [])

  // Resolve a dot-path key against the current locale's translations,
  // falling back to English if missing.
  const t = useCallback((key, vars = {}) => {
    const parts = key.split('.')
    let val = LOCALES[locale]
    for (const p of parts) {
      val = val?.[p]
      if (val === undefined) break
    }
    if (val === undefined) {
      let fallback = LOCALES.en
      for (const p of parts) {
        fallback = fallback?.[p]
        if (fallback === undefined) break
      }
      val = fallback ?? key
    }
    if (typeof val !== 'string') return key
    return val.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`)
  }, [locale])

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  return useContext(I18nContext)
}
