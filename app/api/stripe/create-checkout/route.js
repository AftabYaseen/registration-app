// New organizer plans are billed through Authorize.net (/api/billing/checkout).
// This route stays so old clients get a clear error instead of opening Stripe.
export async function POST() {
  return Response.json({
    error: 'Plan billing has moved to Authorize.net. Start checkout from the billing page.',
  }, { status: 410 })
}
