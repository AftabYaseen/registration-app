import { Resend } from 'resend'

// POST /api/contact — send a contact form message.
//
// Body: { name, email, subject?, message }
// Sends to CONTACT_EMAIL env var (defaults to EMAIL_FROM) and CCs the sender.
// Never throws — if email isn't configured we log to the server console so
// the form still "works" in dev.
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const name = (body.name || '').trim()
    const email = (body.email || '').trim()
    const subject = (body.subject || 'Website contact form').trim()
    const message = (body.message || '').trim()

    if (!name || !email || !message) {
      return Response.json({ error: 'Name, email, and message are required' }, { status: 400 })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Please enter a valid email' }, { status: 400 })
    }

    const apiKey = process.env.RESEND_API_KEY
    const to = process.env.CONTACT_EMAIL || process.env.EMAIL_FROM

    if (!apiKey || !to) {
      console.log('[contact] No RESEND_API_KEY or CONTACT_EMAIL — logged below instead of sending')
      console.log('[contact] From:', name, `<${email}>`)
      console.log('[contact] Subject:', subject)
      console.log('[contact] Message:', message)
      return Response.json({ ok: true, sent: false, message: 'Logged on server (email not configured)' })
    }

    const resend = new Resend(apiKey)
    const from = process.env.EMAIL_FROM || 'onboarding@resend.dev'

    const result = await resend.emails.send({
      from,
      to,
      replyTo: email,
      subject: `[Contact form] ${subject}`,
      html: `
        <p><strong>From:</strong> ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p>
        <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
        <hr>
        <pre style="font-family:inherit;white-space:pre-wrap">${escapeHtml(message)}</pre>
      `
    })

    if (result?.error) {
      console.error('[contact] Resend error:', result.error)
      return Response.json({ error: result.error.message || 'Send failed' }, { status: 500 })
    }

    return Response.json({ ok: true, sent: true })
  } catch (err) {
    console.error('[contact] POST exception:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
