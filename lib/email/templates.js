// Inline-styled HTML so it renders in Gmail / Outlook / Apple Mail
// without depending on a CSS file. Keep this minimal — no images, no
// complex layout. Email clients break creative layouts.

import { googleCalendarUrl } from '@/lib/calendar'

function escapeHtml(str) {
  if (str == null) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDate(dateString) {
  if (!dateString) return ''
  try {
    return new Date(dateString).toLocaleString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    })
  } catch {
    return dateString
  }
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(Number(amount) || 0)
}

export function confirmationEmailSubject(event) {
  return `You're registered: ${event?.title || 'Your event'}`
}

// ── Organizer broadcast ─────────────────────────────────────────────────────

export function broadcastEmailHTML({ subject, body, eventTitle, appUrl }) {
  const safeTitle = escapeHtml(eventTitle || 'An event you registered for')
  // Convert plain newlines to <br> so the organizer's line breaks are preserved.
  const safeBody = escapeHtml(body || '').replace(/\n/g, '<br>')
  const baseUrl = (appUrl || '').replace(/\/$/, '')

  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f9fafb;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
          <!-- Header -->
          <tr>
            <td style="padding:24px 32px 16px;border-bottom:1px solid #f3f4f6;">
              <p style="margin:0;font-size:12px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:#9ca3af;">Message from the organiser</p>
              <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">Re: <strong style="color:#374151;">${safeTitle}</strong></p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:28px 32px;font-size:15px;line-height:1.7;color:#111827;">
              ${safeBody}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px 24px;border-top:1px solid #f3f4f6;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">
                You&rsquo;re receiving this because you registered for ${safeTitle}.
                ${baseUrl ? `<br><a href="${baseUrl}/registrations" style="color:#6b7280;">View your registrations</a>` : ''}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

// ── Reminder ────────────────────────────────────────────────────────────────

export function reminderEmailSubject(event) {
  return `Reminder: ${event?.title || 'Your event'} is tomorrow`
}

export function reminderEmailHTML({ registration, event, appUrl }) {
  const confirmationCode = registration?.confirmation_code || registration?.id || ''
  const confirmationUrl = appUrl
    ? `${appUrl.replace(/\/$/, '')}/registrations/${registration.id}/confirmation`
    : null
  const gcalUrl = googleCalendarUrl(event)

  const eventTitle = escapeHtml(event?.title || 'Your event')
  const startDate = escapeHtml(formatDate(event?.start_date))
  const location = event?.is_virtual
    ? `Online${event?.virtual_platform ? ` — ${escapeHtml(event.virtual_platform)}` : ''}`
    : escapeHtml(
        [event?.venue_name, event?.venue_city, event?.venue_country]
          .filter(Boolean)
          .join(', ') || 'Venue TBA'
      )

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Reminder: ${eventTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f9fafb;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">

          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 16px 32px;text-align:center;">
              <div style="display:inline-block;width:56px;height:56px;border-radius:9999px;background-color:#fef3c7;line-height:56px;text-align:center;font-size:28px;">⏰</div>
              <h1 style="margin:16px 0 4px;font-size:22px;font-weight:700;color:#111827;">See you tomorrow!</h1>
              <p style="margin:0;color:#6b7280;font-size:14px;">${eventTitle} is coming up.</p>
            </td>
          </tr>

          <!-- Confirmation code -->
          <tr>
            <td style="padding:0 32px 24px 32px;text-align:center;">
              <div style="background-color:#f3f4f6;border:1px solid #e5e7eb;border-radius:8px;padding:16px;">
                <p style="margin:0 0 6px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#6b7280;">Your confirmation code</p>
                <p style="margin:0;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:#111827;">${escapeHtml(confirmationCode)}</p>
                <p style="margin:8px 0 0;font-size:12px;color:#9ca3af;">Show this at the door for check-in.</p>
              </div>
            </td>
          </tr>

          <!-- Event details -->
          <tr>
            <td style="padding:0 32px 24px 32px;">
              <h2 style="margin:0 0 12px;font-size:16px;font-weight:600;color:#111827;">Event details</h2>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="padding:6px 0;font-size:14px;color:#6b7280;width:90px;">When</td>
                  <td style="padding:6px 0;font-size:14px;color:#111827;">${startDate || '—'}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;font-size:14px;color:#6b7280;">Where</td>
                  <td style="padding:6px 0;font-size:14px;color:#111827;">${location}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- CTA -->
          <tr>
            <td style="padding:0 32px 16px 32px;text-align:center;">
              ${confirmationUrl ? `<a href="${confirmationUrl}" style="display:inline-block;background-color:#0EA5E9;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px;margin-bottom:12px;">View ticket &amp; QR code</a>` : ''}
            </td>
          </tr>

          <!-- Calendar links -->
          ${gcalUrl ? `
          <tr>
            <td style="padding:0 32px 24px 32px;text-align:center;">
              <a href="${escapeHtml(gcalUrl)}" style="display:inline-block;padding:8px 16px;border:1px solid #d1d5db;border-radius:6px;font-size:13px;color:#374151;text-decoration:none;font-weight:500;">Add to Google Calendar</a>
            </td>
          </tr>` : ''}

          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px 24px 32px;text-align:center;border-top:1px solid #f3f4f6;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">You&rsquo;re receiving this because you registered for ${eventTitle}.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export function confirmationEmailHTML({ registration, event, ticketType, appUrl }) {
  const confirmationCode = registration?.confirmation_code || registration?.id || ''
  const confirmationUrl = appUrl
    ? `${appUrl.replace(/\/$/, '')}/registrations/${registration.id}/confirmation`
    : null
  const icsUrl = confirmationUrl
    ? `${appUrl.replace(/\/$/, '')}/api/calendar/${registration.id}`
    : null
  const gcalUrl = googleCalendarUrl(event)

  const eventTitle = escapeHtml(event?.title || 'Your event')
  const startDate = escapeHtml(formatDate(event?.start_date))
  const location = event?.is_virtual
    ? `Online${event?.virtual_platform ? ` — ${escapeHtml(event.virtual_platform)}` : ''}`
    : escapeHtml(
        [event?.venue_name, event?.venue_city, event?.venue_country]
          .filter(Boolean)
          .join(', ') || 'Venue TBA'
      )
  const ticketName = escapeHtml(ticketType?.name || 'General Admission')
  const ticketQuantity = Number(registration?.quantity || 1)
  const total = formatCurrency(registration?.total_amount)

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>${eventTitle} — Registration Confirmed</title>
</head>
<body style="margin:0;padding:0;background-color:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f9fafb;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">

          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 16px 32px;text-align:center;">
              <div style="display:inline-block;width:56px;height:56px;border-radius:9999px;background-color:#d1fae5;line-height:56px;text-align:center;font-size:28px;">✓</div>
              <h1 style="margin:16px 0 4px;font-size:22px;font-weight:700;color:#111827;">You&rsquo;re registered!</h1>
              <p style="margin:0;color:#6b7280;font-size:14px;">A confirmation of your registration is below.</p>
            </td>
          </tr>

          <!-- Confirmation code -->
          <tr>
            <td style="padding:0 32px 24px 32px;text-align:center;">
              <div style="background-color:#f3f4f6;border:1px solid #e5e7eb;border-radius:8px;padding:16px;">
                <p style="margin:0 0 6px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#6b7280;">Confirmation code</p>
                <p style="margin:0;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:#111827;">${escapeHtml(confirmationCode)}</p>
              </div>
            </td>
          </tr>

          <!-- Event details -->
          <tr>
            <td style="padding:0 32px 24px 32px;">
              <h2 style="margin:0 0 12px;font-size:16px;font-weight:600;color:#111827;">${eventTitle}</h2>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="padding:6px 0;font-size:14px;color:#6b7280;width:90px;">When</td>
                  <td style="padding:6px 0;font-size:14px;color:#111827;">${startDate || '—'}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;font-size:14px;color:#6b7280;">Where</td>
                  <td style="padding:6px 0;font-size:14px;color:#111827;">${location}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;font-size:14px;color:#6b7280;">Ticket</td>
                  <td style="padding:6px 0;font-size:14px;color:#111827;">${ticketName} &times; ${ticketQuantity}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;font-size:14px;color:#6b7280;">Total</td>
                  <td style="padding:6px 0;font-size:14px;color:#111827;font-weight:600;">${total}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- CTA -->
          ${confirmationUrl ? `
          <tr>
            <td style="padding:0 32px 32px 32px;text-align:center;">
              <a href="${confirmationUrl}" style="display:inline-block;background-color:#0EA5E9;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px;">View your ticket &amp; QR code</a>
              <p style="margin:12px 0 0;font-size:12px;color:#9ca3af;">Show your QR code at the event for check-in.</p>
            </td>
          </tr>` : ''}

          <!-- Add to Calendar -->
          ${gcalUrl || icsUrl ? `
          <tr>
            <td style="padding:0 32px 24px 32px;text-align:center;">
              <p style="margin:0 0 10px;font-size:13px;color:#6b7280;">Add this event to your calendar</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                <tr>
                  ${gcalUrl ? `<td style="padding:0 4px;">
                    <a href="${escapeHtml(gcalUrl)}" style="display:inline-block;padding:8px 16px;border:1px solid #d1d5db;border-radius:6px;font-size:13px;color:#374151;text-decoration:none;font-weight:500;">Google Calendar</a>
                  </td>` : ''}
                  ${icsUrl ? `<td style="padding:0 4px;">
                    <a href="${escapeHtml(icsUrl)}" style="display:inline-block;padding:8px 16px;border:1px solid #d1d5db;border-radius:6px;font-size:13px;color:#374151;text-decoration:none;font-weight:500;">Apple / Outlook (.ics)</a>
                  </td>` : ''}
                </tr>
              </table>
            </td>
          </tr>` : ''}

          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px 24px 32px;text-align:center;border-top:1px solid #f3f4f6;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">Save this email&nbsp;&mdash;&nbsp;you&rsquo;ll need the confirmation code for check-in.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

// ── Speaker invitation ───────────────────────────────────────────────────────

export function speakerInviteEmailHTML({ speakerName, eventTitle, eventDate, eventVenue, organizerName, portalUrl }) {
  const safeName = escapeHtml(speakerName || 'Speaker')
  const safeEvent = escapeHtml(eventTitle || 'Upcoming Event')
  const safeDate = escapeHtml(eventDate || '')
  const safeVenue = escapeHtml(eventVenue || '')
  const safeOrganizer = escapeHtml(organizerName || 'The organizer')
  const safePortal = escapeHtml(portalUrl || '')

  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Speaker Invitation -- ${safeEvent}</title></head>
<body style="margin:0;padding:0;background-color:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f9fafb;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
          <tr>
            <td style="padding:32px 32px 24px;background:#111827;text-align:center;">
              <p style="margin:0;font-size:13px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#9ca3af;">You are invited</p>
              <p style="margin:8px 0 0;font-size:20px;font-weight:700;color:#ffffff;">Speaker Invitation</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 32px 24px;font-size:15px;line-height:1.7;color:#374151;">
              <p style="margin:0 0 16px;">Hi ${safeName},</p>
              <p style="margin:0 0 16px;">${safeOrganizer} has invited you to speak at <strong style="color:#111827;">${safeEvent}</strong>${safeDate ? ` on <strong style="color:#111827;">${safeDate}</strong>` : ''}.${safeVenue ? ` The event will be held at ${safeVenue}.` : ''}</p>
              <p style="margin:0 0 24px;">Use the Speaker Portal to update your bio, presentation title, description, and slide links at any time before the event.</p>
              ${safePortal ? `<p style="margin:0;text-align:center;"><a href="${safePortal}" style="display:inline-block;padding:12px 28px;background-color:#111827;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">Go to Speaker Portal</a></p>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 24px;border-top:1px solid #f3f4f6;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">Questions? Reply to this email or contact the event organiser directly.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}
