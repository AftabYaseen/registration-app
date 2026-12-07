import { cronAuthorised } from '@/lib/cron-auth'
import { anetConfigured } from '@/lib/authorizenet/client'
import { sweepCheckouts } from '@/lib/authorizenet/checkout'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'Cron is not configured' }, { status: 500 })
  if (!cronAuthorised(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!anetConfigured()) return Response.json({ ok: true, report: { skipped: 'authorize_net_not_configured' } })
  try {
    const report = await sweepCheckouts()
    return Response.json({ ok: true, report })
  } catch (err) {
    console.error('[cron sweep]', err instanceof Error ? err.message : 'failed')
    return Response.json({ ok: false }, { status: 500 })
  }
}
