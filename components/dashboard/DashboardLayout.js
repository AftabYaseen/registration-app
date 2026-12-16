'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSiteLogo, useOrganizationLogo } from '@/lib/hooks/useLogo'
import ProfileDropdown from '@/components/ui/ProfileDropdown'
import ReportIssueLink from '@/components/ui/ReportIssueLink'

export default function DashboardLayout({ children, user, profile, navigation = [] }) {
  const router = useRouter()
  const { logo: siteLogo } = useSiteLogo()
  const { logo: orgLogo } = useOrganizationLogo(profile?.organization_id)

  // Use organization logo for management/team members, site logo for super admin
  const displayLogo = profile?.role === 'super_admin' ? siteLogo : (orgLogo || siteLogo)

  const getRoleColor = (role) => {
    const colors = {
      super_admin: 'bg-accent text-white',
      admin: 'bg-accent text-white',
      management: 'bg-primary text-white',
      organizer: 'bg-primary text-white',
      speaker: 'bg-secondary text-white',
      staff: 'bg-primary text-white',
      volunteer: 'bg-primary text-white',
      attendee: 'bg-gray-100 text-gray-800',
      guest: 'bg-gray-100 text-gray-800'
    }
    return colors[role] || colors.attendee
  }

  const formatRoleName = (role) => {
    if (role === 'super_admin') return 'Super Admin'
    return role.charAt(0).toUpperCase() + role.slice(1)
  }

  return (
    <div className="min-h-screen bg-primary-50">
      {/* Header */}
      <header className="bg-white shadow-md border-b border-primary-100">
        <div className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <Link href="/dashboard" className="flex items-center gap-3">
                {displayLogo ? (
                  <img 
                    src={displayLogo} 
                    alt="Logo" 
                    className="h-10 w-10 object-contain rounded-lg"
                  />
                ) : (
                  <div className="h-8 w-8 bg-primary rounded-lg flex items-center justify-center">
                    <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                    </svg>
                  </div>
                )}
                <h1 className="text-2xl font-bold text-primary cursor-pointer">At The Roc</h1>
              </Link>
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${getRoleColor(profile.role)}`}>
                {formatRoleName(profile.role)}
              </span>
            </div>

            <div className="flex items-center space-x-6">
              {/* Navigation */}
              <nav className="hidden md:flex items-center space-x-6">
                {navigation.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="text-gray-600 hover:text-primary font-medium transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
                <ReportIssueLink className="text-sm font-medium text-gray-600 hover:text-primary transition-colors whitespace-nowrap" />
              </nav>

              {/* User menu */}
              <ProfileDropdown profile={profile} />
            </div>
          </div>
          <div className="md:hidden pb-3">
            <ReportIssueLink className="text-sm font-medium text-gray-600 hover:text-primary transition-colors" />
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  )
}