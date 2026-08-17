import { Inter } from 'next/font/google'
import "./globals.css";
import ColorProvider from '@/components/ColorProvider'
import CookieConsent from '@/components/ui/CookieConsent'
import { getSiteSettings } from '@/lib/site-settings'

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
})

export const metadata = {
  title: 'At The Roc - Event Registration & Management',
  description: 'Professional event registration and management platform',
}

// Layout is async so we can fetch site_settings on the server and
// hand the values to ColorProvider as initial state. We ALSO inject
// the CSS variables inline in <head> so the very first paint already
// has the correct colors — eliminating the green/yellow → custom
// brand color flash on reload.
export default async function RootLayout({ children }) {
  const settings = await getSiteSettings()
  const { colors } = settings

  const cssVars = `:root{--color-primary:${colors.primary};--color-secondary:${colors.secondary};--color-accent:${colors.accent};}`

  return (
    <html lang="en" className={inter.variable}>
      <head>
        {/* Inline CSS variables so the first paint matches the user's
            saved brand colors. Without this, the page flashes the
            Tailwind defaults for ~200ms while React hydrates and the
            ColorProvider effect runs. */}
        <style dangerouslySetInnerHTML={{ __html: cssVars }} />
        {settings.logo && (
          <>
            <link rel="icon" href={settings.logo} type="image/png" />
            <link rel="apple-touch-icon" href={settings.logo} />
          </>
        )}
      </head>
      <body className={`${inter.className} antialiased`}>
        <ColorProvider initial={settings}>
          {children}
          <CookieConsent />
        </ColorProvider>
      </body>
    </html>
  );
}
