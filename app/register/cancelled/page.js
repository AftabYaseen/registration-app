'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'

function CancelledContent() {
  const searchParams = useSearchParams()
  const packageId = searchParams.get('package')

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50 p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-gray-100 p-8 text-center">
        {/* Warning icon */}
        <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-amber-100 flex items-center justify-center">
          <svg className="w-10 h-10 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.832c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Payment cancelled
        </h1>
        <p className="text-gray-600 mb-2">
          Your account has been created but no subscription is active yet.
        </p>
        <p className="text-sm text-gray-500 mb-8">
          You can complete payment anytime from your dashboard to unlock organizer features.
        </p>

        <div className="space-y-3">
          <Link
            href="/register"
            className="block w-full py-3 rounded-xl font-semibold text-sm bg-primary text-white hover:bg-primary/90 shadow-lg shadow-primary/25 transition-all text-center"
          >
            Try again
          </Link>
          <Link
            href="/login"
            className="block w-full py-3 rounded-xl font-semibold text-sm bg-gray-100 text-gray-700 hover:bg-gray-200 transition-all text-center"
          >
            Go to login
          </Link>
          <Link
            href="/"
            className="block w-full py-3 rounded-xl font-semibold text-sm text-gray-500 hover:text-gray-700 transition-all text-center"
          >
            Back to home
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function RegisterCancelledPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    }>
      <CancelledContent />
    </Suspense>
  )
}
