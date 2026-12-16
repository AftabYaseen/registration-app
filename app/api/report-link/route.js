import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { reportDestination, safeScreen, signReportToken } from '@/lib/report-token.mjs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const UNAVAILABLE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Report an issue | At The Roc</title>
<style>
  body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; background: #f9fafb; color: #111827; line-height: 1.6; }
  main { max-width: 32rem; margin: 4rem auto; padding: 0 1.25rem; }
  h1 { font-size: 1.75rem; letter-spacing: -0.02em; line-height: 1.2; }
  a { color: #15803d; }
</style>
</head>
<body>
<main>
  <h1>We could not open the report form</h1>
  <p>Reporting is temporarily unavailable. Please try again later, or contact us and we will help.</p>
  <p><a href="/contact">Contact At The Roc</a></p>
  <p><a href="/">Back to home</a></p>
</main>
</body>
</html>`

function unavailable() {
  return new NextResponse(UNAVAILABLE_HTML, {
    status: 503,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function redirectTo(url) {
  const response = NextResponse.redirect(url, 302)
  response.headers.set('cache-control', 'no-store')
  return response
}

function displayName(profile, user) {
  const fromProfile = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim()
  if (fromProfile) return fromProfile
  const meta = user?.user_metadata || {}
  const fromMeta = [meta.first_name, meta.last_name].filter(Boolean).join(' ').trim()
    || (typeof meta.full_name === 'string' ? meta.full_name.trim() : '')
    || (typeof meta.name === 'string' ? meta.name.trim() : '')
  return fromMeta || undefined
}

/**
 * Signed-in users are sent to the VICkey support queue.
 * REPORT_APP_SECRET stays on the server: it is never returned or logged.
 */
export async function GET(request) {
  const screen = safeScreen(request.nextUrl.searchParams.get('screen'))

  let user = null
  let name
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getUser()
    if (!error && data?.user) user = data.user

    if (user) {
      try {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('first_name, last_name')
          .eq('id', user.id)
          .maybeSingle()
        name = displayName(profile, user)
      } catch {
        name = displayName(null, user)
      }
    }
  } catch {
    user = null
  }

  if (!user) {
    const login = new URL('/login', request.url)
    const back = new URL('/api/report-link', request.url)
    if (screen) back.searchParams.set('screen', screen)
    login.searchParams.set('redirectTo', `${back.pathname}${back.search}`)
    return redirectTo(login)
  }

  const app = process.env.REPORT_APP_KEY?.trim() ?? ''
  const secret = process.env.REPORT_APP_SECRET ?? ''
  const base = process.env.VICKEY_REPORT_URL?.trim() ?? ''
  const missing = [
    app ? null : 'REPORT_APP_KEY',
    secret ? null : 'REPORT_APP_SECRET',
    base ? null : 'VICKEY_REPORT_URL',
  ].filter(Boolean)

  if (missing.length > 0) {
    console.error(`[report-link] missing ${missing.join(', ')}`)
    return unavailable()
  }

  const version = process.env.NEXT_PUBLIC_APP_VERSION?.trim() || undefined

  try {
    const token = signReportToken({
      secret,
      app,
      sub: user.id,
      email: user.email ?? '',
      name,
      screen,
      version,
    })
    const destination = reportDestination(base, app, token)
    if (!destination) {
      console.error('[report-link] VICKEY_REPORT_URL is not a valid URL')
      return unavailable()
    }
    return redirectTo(destination)
  } catch {
    console.error('[report-link] could not build the report link')
    return unavailable()
  }
}
