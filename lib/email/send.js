import { Resend } from 'resend'
import { confirmationEmailHTML, confirmationEmailSubject, reminderEmailHTML, reminderEmailSubject, broadcastEmailHTML, speakerInviteEmailHTML } from './templates'

// Lazy-instantiated singleton so importing this module doesn't
// require RESEND_API_KEY at build time (it's only checked at send time).
let _client = null
function client() {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return null
  if (!_client) _client = new Resend(apiKey)
  return _client
}

// Fire-and-forget email send. Returns { sent: true } on success,
// { skipped: true, reason } if disabled by config, or
// { sent: false, error } on failure. NEVER throws — callers can
// await this without try/catch and registrations still succeed if
// email fails.
export async function sendConfirmationEmail({ to, registration, event, ticketType, appUrl }) {
  if (!to) return { sent: false, error: 'No recipient email' }

  const c = client()
  if (!c) {
    // Useful in dev so you can still register without configuring an
    // email provider. The console line tells you what would've sent.
    console.log(`[email] RESEND_API_KEY not set — skipping confirmation to ${to}`)
    return { skipped: true, reason: 'no_api_key' }
  }

  const from = process.env.EMAIL_FROM || 'onboarding@resend.dev'

  try {
    const result = await c.emails.send({
      from,
      to,
      subject: confirmationEmailSubject(event),
      html: confirmationEmailHTML({ registration, event, ticketType, appUrl })
    })
    if (result?.error) {
      console.error('[email] Resend returned error:', result.error)
      return { sent: false, error: result.error.message || 'send_failed' }
    }
    return { sent: true, id: result?.data?.id }
  } catch (err) {
    console.error('[email] Send threw:', err)
    return { sent: false, error: err.message || 'send_threw' }
  }
}

export async function sendBroadcastEmail({ to, subject, body, eventTitle, appUrl }) {
  if (!to) return { sent: false, error: 'No recipient email' }

  const c = client()
  if (!c) {
    console.log(`[email] RESEND_API_KEY not set — skipping broadcast to ${to}`)
    return { skipped: true, reason: 'no_api_key' }
  }

  const from = process.env.EMAIL_FROM || 'onboarding@resend.dev'

  try {
    const result = await c.emails.send({
      from,
      to,
      subject,
      html: broadcastEmailHTML({ subject, body, eventTitle, appUrl })
    })
    if (result?.error) {
      console.error('[email] Broadcast error:', result.error)
      return { sent: false, error: result.error.message || 'send_failed' }
    }
    return { sent: true, id: result?.data?.id }
  } catch (err) {
    console.error('[email] Broadcast threw:', err)
    return { sent: false, error: err.message || 'send_threw' }
  }
}

export async function sendReminderEmail({ to, registration, event, appUrl }) {
  if (!to) return { sent: false, error: 'No recipient email' }

  const c = client()
  if (!c) {
    console.log(`[email] RESEND_API_KEY not set — skipping reminder to ${to}`)
    return { skipped: true, reason: 'no_api_key' }
  }

  const from = process.env.EMAIL_FROM || 'onboarding@resend.dev'

  try {
    const result = await c.emails.send({
      from,
      to,
      subject: reminderEmailSubject(event),
      html: reminderEmailHTML({ registration, event, appUrl })
    })
    if (result?.error) {
      console.error('[email] Resend reminder error:', result.error)
      return { sent: false, error: result.error.message || 'send_failed' }
    }
    return { sent: true, id: result?.data?.id }
  } catch (err) {
    console.error('[email] Reminder send threw:', err)
    return { sent: false, error: err.message || 'send_threw' }
  }
}

export async function sendSpeakerInviteEmail({ to, speakerName, eventTitle, eventDate, eventVenue, organizerName, appUrl }) {
  if (!to) return { sent: false, error: 'No recipient email' }
  const c = client()
  if (!c) {
    console.log(`[email] RESEND_API_KEY not set -- skipping speaker invite to ${to}`)
    return { skipped: true, reason: 'no_api_key' }
  }
  const from = process.env.EMAIL_FROM || 'onboarding@resend.dev'
  const portalUrl = appUrl ? `${appUrl.replace(/\/$/, '')}/speaker` : null
  try {
    const result = await c.emails.send({
      from,
      to,
      subject: `You have been invited to speak at ${eventTitle || 'an upcoming event'}`,
      html: speakerInviteEmailHTML({ speakerName, eventTitle, eventDate, eventVenue, organizerName, portalUrl })
    })
    if (result?.error) return { sent: false, error: result.error.message || 'send_failed' }
    return { sent: true, id: result?.data?.id }
  } catch (err) {
    return { sent: false, error: err.message || 'send_threw' }
  }
}
