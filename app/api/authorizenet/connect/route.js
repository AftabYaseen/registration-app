// Per-organizer Authorize.net keys are not used. Ticket payments use the platform account.
export async function POST() {
  return Response.json({
    error: 'Ticket payments use the platform Authorize.net account. Organizer keys are not accepted.',
  }, { status: 410 })
}
