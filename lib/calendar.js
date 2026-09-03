// Calendar link and ICS generation utilities.
// All date formatting uses UTC so downloads work regardless of the
// viewer's local timezone — the event's stored dates are already UTC.

function icsDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toISOString().replace(/[-:.]/g, '').slice(0, 15) + 'Z'
}

function icsEscape(str) {
  if (!str) return ''
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n')
}

function locationString(event) {
  if (!event) return ''
  if (event.is_virtual) {
    const parts = ['Online']
    if (event.virtual_platform) parts.push(event.virtual_platform)
    if (event.virtual_link) parts.push(event.virtual_link)
    return parts.join(' — ')
  }
  return [event.venue_name, event.venue_address, event.venue_city, event.venue_state, event.venue_country]
    .filter(Boolean)
    .join(', ')
}

// Returns a Google Calendar "add event" URL for the given event object.
export function googleCalendarUrl(event) {
  if (!event) return null
  const fmt = (d) => icsDate(d)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title || 'Event',
    dates: `${fmt(event.start_date)}/${fmt(event.end_date || event.start_date)}`,
    details: event.short_description || event.description || '',
    location: locationString(event),
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

// Returns an Outlook Web calendar "add event" URL.
export function outlookCalendarUrl(event) {
  if (!event) return null
  const params = new URLSearchParams({
    subject: event.title || 'Event',
    startdt: event.start_date ? new Date(event.start_date).toISOString() : '',
    enddt: event.end_date ? new Date(event.end_date).toISOString() : '',
    location: locationString(event),
    body: event.short_description || event.description || '',
    path: '/calendar/action/compose',
    rru: 'addevent',
  })
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`
}

// Returns the raw text content of an .ics file for the given event + registration.
export function generateICS({ event, registration }) {
  if (!event) return null
  const uid = `${registration?.id || registration?.confirmation_code || Date.now()}@attheroce.com`
  const now = icsDate(new Date().toISOString())
  const location = locationString(event)

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//At The Roc//Registration//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${now}`,
    `DTSTART:${icsDate(event.start_date)}`,
    `DTEND:${icsDate(event.end_date || event.start_date)}`,
    `SUMMARY:${icsEscape(event.title)}`,
    location ? `LOCATION:${icsEscape(location)}` : null,
    event.short_description ? `DESCRIPTION:${icsEscape(event.short_description)}` : null,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}
