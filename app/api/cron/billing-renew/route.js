import { cronAuthorised } from '@/lib/cron-auth'
import { anetConfigured } from '@/lib/authorizenet/client'
import { sweepCheckouts } from '@/lib/authorizenet/checkout'
import { runRenewals } from '@/lib/authorizenet/renewals'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Daily: confirm any checkouts the 5-minute sweep still has open, then renew plans.
export async function GET(request) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'Cron is not configured' }, { status: 500 })
  if (!cronAuthorised(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!anetConfigured()) return Response.json({ ok: true, report: { skipped: 'authorize_net_not_configured' } })

  const report = {}
  let failed = false
  try {
    report.checkouts = await sweepCheckouts()
  } catch (err) {
    failed = true
    report.checkouts = 'failed'
    console.error('[cron billing] sweep:', err instanceof Error ? err.message : 'failed')
  }
  try {
    report.renewals = await runRenewals(Date.now())
  } catch (err) {
    failed = true
    report.renewals = 'failed'
    console.error('[cron billing] renewals:', err instanceof Error ? err.message : 'failed')
  }
  return Response.json({ ok: !failed, report }, { status: failed ? 500 : 200 })
}
