import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const ALLOWED_ROLES = ['organizer', 'admin', 'super_admin']

// GET /api/organizer/events/[id]/attendees/export
// Returns a CSV of all non-cancelled registrations for the event.
// Only accessible to the event owner (or admin).
export async function GET(request, { params }) {
  try {
    const { id: eventId } = await params

    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data: event } = await adminClient
      .from('events')
      .select('id, title, created_by')
      .eq('id', eventId)
      .single()

    if (!event) return Response.json({ error: 'Event not found' }, { status: 404 })

    if (!['admin', 'super_admin'].includes(profile.role) && event.created_by !== user.id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data: regs, error: regsErr } = await adminClient
      .from('registrations')
      .select('id, user_id, status, payment_status, total_amount, quantity, confirmation_code, checked_in_at, created_at, ticket_type_id, dietary_restrictions, accessibility_needs, emergency_contact_name, emergency_contact_phone, special_requirements')
      .eq('event_id', eventId)
      .neq('status', 'cancelled')
      .order('created_at', { ascending: true })

    if (regsErr) return Response.json({ error: regsErr.message }, { status: 500 })

    const userIds = [...new Set((regs || []).map(r => r.user_id).filter(Boolean))]
    const ticketTypeIds = [...new Set((regs || []).map(r => r.ticket_type_id).filter(Boolean))]

    const [profilesRes, ticketTypesRes] = await Promise.all([
      userIds.length > 0
        ? adminClient.from('user_profiles').select('id, first_name, last_name, email, company, job_title, phone').in('id', userIds)
        : Promise.resolve({ data: [] }),
      ticketTypeIds.length > 0
        ? adminClient.from('ticket_types').select('id, name').in('id', ticketTypeIds)
        : Promise.resolve({ data: [] })
    ])

    const profileMap = Object.fromEntries((profilesRes.data || []).map(p => [p.id, p]))
    const ticketTypeMap = Object.fromEntries((ticketTypesRes.data || []).map(t => [t.id, t]))

    // Build CSV
    const headers = [
      'Confirmation Code', 'First Name', 'Last Name', 'Email', 'Company',
      'Job Title', 'Phone', 'Ticket Type', 'Quantity', 'Total ($)',
      'Payment Status', 'Registration Status', 'Checked In', 'Check-In Time',
      'Dietary Restrictions', 'Accessibility Needs', 'Emergency Contact Name',
      'Emergency Contact Phone', 'Special Requirements', 'Registered At'
    ]

    const rows = (regs || []).map(r => {
      const p = profileMap[r.user_id] || {}
      const tt = ticketTypeMap[r.ticket_type_id] || {}
      return [
        r.confirmation_code || r.id.slice(0, 8),
        p.first_name || '',
        p.last_name || '',
        p.email || '',
        p.company || '',
        p.job_title || '',
        p.phone || '',
        tt.name || '',
        r.quantity || 1,
        (Number(r.total_amount) || 0).toFixed(2),
        r.payment_status || '',
        r.status || '',
        r.checked_in_at ? 'Yes' : 'No',
        r.checked_in_at ? new Date(r.checked_in_at).toLocaleString() : '',
        r.dietary_restrictions || '',
        r.accessibility_needs || '',
        r.emergency_contact_name || '',
        r.emergency_contact_phone || '',
        r.special_requirements || '',
        r.created_at ? new Date(r.created_at).toLocaleString() : ''
      ]
    })

    const csvEscape = (v) => {
      const s = String(v ?? '')
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`
      }
      return s
    }

    const csvLines = [
      headers.map(csvEscape).join(','),
      ...rows.map(row => row.map(csvEscape).join(','))
    ]
    const csv = csvLines.join('\r\n')

    const safeTitle = (event.title || 'attendees').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
    const filename = `${safeTitle}-attendees.csv`

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`
      }
    })
  } catch (err) {
    console.error('Attendee export error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
