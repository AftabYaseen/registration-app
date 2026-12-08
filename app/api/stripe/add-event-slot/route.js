// Extra event slots are billed through Authorize.net (/api/billing/add-event-slot).
export async function POST() {
  return Response.json({
    error: 'Event slots are billed through Authorize.net now.',
  }, { status: 410 })
}
