'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSiteLogo } from '@/lib/hooks/useLogo'
import { TicketIcon } from '@/components/ui/Icons'

const NAV_LINKS = [
  { href: '/browse',  label: 'Browse Events' },
  { href: '/how-to',  label: 'How It Works' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/contact', label: 'Contact' },
]

export default function SiteNav({ user }) {
  const { logo } = useSiteLogo()
  const pathname = usePathname()

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center py-4">
          <Link href="/" className="flex items-center gap-3 group">
            {logo ? (
              <img src={logo} alt="At The Roc" className="h-10 w-10 object-contain rounded-lg" />
            ) : (
              <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                <TicketIcon className="w-6 h-6 text-white" />
              </div>
            )}
            <span className="text-xl font-bold text-gray-900">At The Roc</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-7">
            {NAV_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? 'page' : undefined}
                className={`text-sm font-medium transition-colors ${
                  pathname === href
                    ? 'text-primary'
                    : 'text-gray-600 hover:text-primary'
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link href="/dashboard" className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
                Dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" className="hidden sm:inline-block text-sm font-medium text-gray-700 hover:text-primary transition-colors">
                  Sign In
                </Link>
                <Link href="/register" className="px-4 py-2 text-sm font-semibold bg-primary text-white rounded-lg hover:bg-primary-600 transition-colors">
                  Sign Up Free
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
