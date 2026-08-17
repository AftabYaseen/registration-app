'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

const STORAGE_KEY = 'cookie_consent'

export default function CookieConsent() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (!stored) setVisible(true)
    } catch {}
  }, [])

  const accept = (all) => {
    try {
      localStorage.setItem(STORAGE_KEY, all ? 'all' : 'essential')
    } catch {}
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 sm:p-6">
      <div className="max-w-4xl mx-auto bg-white border border-gray-200 rounded-2xl shadow-xl p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 mb-0.5">We use cookies</p>
          <p className="text-sm text-gray-600 leading-snug">
            We use essential cookies to keep the site running and optional analytics cookies to improve your experience.
            See our{' '}
            <Link href="/privacy" className="text-primary underline underline-offset-2 hover:no-underline">
              Privacy Policy
            </Link>{' '}
            for details.
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button
            onClick={() => accept(false)}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            Essential only
          </button>
          <button
            onClick={() => accept(true)}
            className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary-600 rounded-lg transition-colors"
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  )
}
