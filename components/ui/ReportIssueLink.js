'use client'

import { usePathname } from 'next/navigation'

/**
 * Plain anchor on purpose: a Next.js Link would prefetch the route and mint a token.
 * Only render this for a signed-in user.
 */
export default function ReportIssueLink({ className, icon = false }) {
  const pathname = usePathname()
  const screen = pathname && pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : ''
  const href = screen ? `/api/report-link?screen=${encodeURIComponent(screen)}` : '/api/report-link'

  return (
    <a href={href} className={className}>
      {icon ? (
        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ) : null}
      Report an issue
    </a>
  )
}
