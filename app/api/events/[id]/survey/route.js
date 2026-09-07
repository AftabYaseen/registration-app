import { createAdminClient } from '@/lib/supabase/admin'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

async function getUser() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

// GET /api/events/[id]/survey
// Returns:
//   - the current user's own response (if any)
//   - whether they're eligible to submit (confirmed registration)
//   - aggregate stats (for organizers)
export async function GET(request, { params }) {
  const { id: eventId } = await params
  const user = await getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const adminClient = createAdminClient()

  // Check if user has a confirmed registration
  const { data: reg } = await adminClient
    .from('registrations')
    .select('id, status')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .in('status', ['confirmed', 'checked_in'])
    .maybeSingle()

  // Check if user is the organizer/admin for aggregate access
  const { data: profile } = await adminClient
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const isAdmin = ['admin', 'super_admin'].includes(profile?.role)
  let isOrganizer = isAdmin

  if (!isOrganizer) {
    const { data: event } = await adminClient
      .from('events')
      .select('created_by')
      .eq('id', eventId)
      .single()
    isOrganizer = event?.created_by === user.id
  }

  // User's own response
  const { data: ownResponse } = await adminClient
    .from('event_surveys')
    .select('id, overall_rating, enjoyed, improve, attend_again, submitted_at')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle()

  // Aggregate stats for organizer
  let aggregate = null
  if (isOrganizer) {
    const { data: responses } = await adminClient
      .from('event_surveys')
      .select('overall_rating, enjoyed, improve, attend_again')
      .eq('event_id', eventId)

    if (responses && responses.length > 0) {
      const count = responses.length
      const avgRating = responses.reduce((s, r) => s + (r.overall_rating || 0), 0) / count
      const attendAgainYes = responses.filter(r => r.attend_again === true).length
      const comments = responses
        .flatMap(r => [
          r.enjoyed ? { type: 'enjoyed', text: r.enjoyed } : null,
          r.improve ? { type: 'improve', text: r.improve } : null
        ])
        .filter(Boolean)

      aggregate = {
        total: count,
        avg_rating: Math.round(avgRating * 10) / 10,
        attend_again_pct: Math.round((attendAgainYes / count) * 100),
        rating_distribution: [1, 2, 3, 4, 5].map(r => ({
          rating: r,
          count: responses.filter(x => x.overall_rating === r).length
        })),
        comments
      }
    } else {
      aggregate = { total: 0 }
    }
  }

  return Response.json({
    eligible: !!reg,
    own_response: ownResponse || null,
    aggregate,
    is_organizer: isOrganizer
  })
}

// POST /api/events/[id]/survey
// Submits or updates a survey response
export async function POST(request, { params }) {
  const { id: eventId } = await params
  const user = await getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const adminClient = createAdminClient()

  // Must have a confirmed registration
  const { data: reg } = await adminClient
    .from('registrations')
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .in('status', ['confirmed', 'checked_in'])
    .maybeSingle()

  if (!reg) {
    return Response.json({ error: 'You must be a confirmed attendee to submit a survey.' }, { status: 403 })
  }

  const body = await request.json()
  const { overall_rating, enjoyed, improve, attend_again } = body || {}

  if (!overall_rating || overall_rating < 1 || overall_rating > 5) {
    return Response.json({ error: 'overall_rating must be between 1 and 5' }, { status: 400 })
  }

  const { data, error } = await adminClient
    .from('event_surveys')
    .upsert(
      {
        event_id: eventId,
        user_id: user.id,
        overall_rating: Number(overall_rating),
        enjoyed: enjoyed?.trim() || null,
        improve: improve?.trim() || null,
        attend_again: attend_again === true || attend_again === 'true',
        submitted_at: new Date().toISOString()
      },
      { onConflict: 'event_id,user_id' }
    )
    .select()
    .single()

  if (error) {
    console.error('[survey] upsert error:', error)
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json({ survey: data })
}
