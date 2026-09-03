import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

/**
 * GET /api/events/public
 *
 * Returns approved events for the public Browse page.
 * Gate: approval_status = 'approved'  (NOT status = 'published')
 *
 * The `status` field is an organizer workflow field (draft / published /
 * registration_open / cancelled). Admin-created events default to
 * status='draft' even when approved, so gating on status='published'
 * would hide everything. The only meaningful public gate is
 * approval_status = 'approved' — cancelled events are excluded separately.
 *
 * Query params:
 *   search   – title / description keyword
 *   type     – "virtual" | "in-person" | "" (all)
 *   upcoming – "true" (default) to hide past events
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const search   = (searchParams.get('search') || '').trim()
  const type     = (searchParams.get('type')   || '').trim()
  const upcoming = searchParams.get('upcoming') !== 'false' // default true

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return NextResponse.json({ events: [] })

  try {
    const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })

    let query = supabase
      .from('events')
      .select(`
        id, title, short_description, slug,
        start_date, end_date,
        is_virtual, virtual_platform,
        venue_name, venue_city, venue_state,
        featured_image_url, banner_image_url,
        tags, status,
        max_attendees, created_by
      `)
      .eq('approval_status', 'approved')
      .neq('status', 'cancelled')
      .order('start_date', { ascending: true })

    if (upcoming) {
      query = query.gte('start_date', new Date().toISOString())
    }

    if (search) {
      const safeSearch = search.replace(/[%_,()\\.]/g, ' ').trim()
      if (safeSearch) {
        query = query.or(`title.ilike.%${safeSearch}%,short_description.ilike.%${safeSearch}%`)
      }
    }
    if (type === 'virtual')   query = query.eq('is_virtual', true)
    if (type === 'in-person') query = query.eq('is_virtual', false)

    const { data, error } = await query.limit(60)
    if (error) {
      console.error('[/api/events/public]', error)
      return NextResponse.json({ events: [] }, { status: 500 })
    }

    // Fetch cheapest ticket price for each event so cards can show price range
    const ids = (data || []).map(e => e.id)
    let ticketMap = {}
    if (ids.length) {
      const { data: tix } = await supabase
        .from('ticket_types')
        .select('event_id, price')
        .in('event_id', ids)
        .eq('is_active', true)
      if (tix) {
        tix.forEach(t => {
          if (!ticketMap[t.event_id]) ticketMap[t.event_id] = []
          ticketMap[t.event_id].push(t.price)
        })
      }
    }

    const events = (data || []).map(ev => {
      const prices = ticketMap[ev.id] || []
      const minPrice = prices.length ? Math.min(...prices) : null
      const maxPrice = prices.length ? Math.max(...prices) : null
      return { ...ev, minPrice, maxPrice }
    })

    return NextResponse.json({ events })
  } catch (err) {
    console.error('[/api/events/public] exception', err)
    return NextResponse.json({ events: [], _exception: err.message })
  }
}
