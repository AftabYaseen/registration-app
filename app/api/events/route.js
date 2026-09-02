import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { isAdmin, canCreateEvents } from '@/lib/auth/roles'

// Map incoming fields from the UI to the actual DB schema columns.
// Column names here MUST match public.events in Supabase exactly —
// PostgreSQL rejects unknown columns on INSERT.
function mapPayloadToEventColumns(body, userId, isAdmin) {
  const title = body.title || body.name || ''
  const slug = (body.slug || title)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')

  const out = {
    // Required
    title,
    slug,
    start_date: body.start_date,
    end_date: body.end_date,

    // Basic info
    description: body.description ?? null,
    short_description: body.short_description ?? null,
    timezone: body.timezone || 'UTC',

    // Venue
    is_virtual: Boolean(body.is_virtual),
    venue_name: body.venue_name ?? body.venue ?? null,
    venue_address: body.venue_address ?? body.address ?? null,
    venue_city: body.venue_city ?? body.city ?? null,
    venue_state: body.venue_state ?? null,
    venue_country: body.venue_country ?? body.country ?? null,
    venue_postal_code: body.venue_postal_code ?? null,
    virtual_platform: body.virtual_platform ?? null,
    virtual_link: body.virtual_link ?? null,

    // Registration window
    max_attendees: body.max_attendees ?? body.capacity ?? null,
    registration_start_date: body.registration_start_date ?? null,
    registration_end_date: body.registration_end_date ?? null,

    // Contact & media
    contact_email: body.contact_email ?? null,
    website_url: body.website_url ?? null,
    featured_image_url: body.featured_image_url ?? body.banner_url ?? null,
    banner_image_url: body.banner_image_url ?? null,
    tags: Array.isArray(body.tags) ? body.tags : null,

    // Tax settings
    tax_enabled: Boolean(body.tax_enabled),
    tax_rate: body.tax_enabled ? (parseFloat(body.tax_rate) || 0) : 0,
    tax_label: body.tax_enabled ? (body.tax_label || 'Tax') : null,

    // Ownership & workflow
    created_by: userId,
    approval_status: 'approved',
    status: body.status || 'published'
  }

  // Strip empty strings so optional columns stay NULL rather than being
  // set to '' (which would defeat IS NULL checks downstream).
  Object.keys(out).forEach((k) => {
    if (out[k] === '') out[k] = null
  })

  return out
}

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  )
}

export async function GET(request) {
  try {
    // Get authenticated user
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()
    
    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get user profile to check role
    const adminClient = createAdminClient()
    const { data: profile, error: profileError } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileError) {
      return Response.json({ error: 'Error fetching profile' }, { status: 500 })
    }

    // Get query parameters
    const { searchParams } = new URL(request.url)
    const filter = searchParams.get('filter') || 'all' // all, my, draft, pending, approved, rejected
    const search = searchParams.get('search') || ''

    let query = adminClient
      .from('events')
      .select(`
        id, title, slug, description, short_description,
        start_date, end_date, timezone,
        venue_name, venue_address, venue_city, venue_state,
        venue_country, venue_postal_code,
        is_virtual, virtual_platform, virtual_link,
        max_attendees, registration_start_date, registration_end_date,
        status, featured_image_url, banner_image_url,
        website_url, contact_email, tags,
        approval_status, approval_notes,
        tax_enabled, tax_rate, tax_label,
        created_by, created_at, updated_at
      `)
      .order('created_at', { ascending: false })

    // Role-based filtering
    if (profile.role === 'organizer') {
      // Organizers see only their own events
      query = query.eq('created_by', user.id)

      if (filter === 'draft') {
        query = query.eq('status', 'draft')
      } else if (filter === 'published') {
        query = query.eq('status', 'published')
      }
    } else if (isAdmin(profile.role)) {
      // Admins / super_admins see all events, but can filter
      if (filter === 'pending_approval') {
        query = query.eq('approval_status', 'pending_approval')
      } else if (filter === 'approved') {
        query = query.eq('approval_status', 'approved')
      } else if (filter === 'rejected') {
        query = query.eq('approval_status', 'rejected')
      }
    } else {
      // Attendees see only approved and published events
      query = query
        .eq('approval_status', 'approved')
        .eq('status', 'published')
    }

    // Apply search filter
    if (search) {
      query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`)
    }

    const { data: events, error: eventsError } = await query

    if (eventsError) {
      console.error('Error fetching events:', eventsError)
      return Response.json({ error: eventsError.message }, { status: 500 })
    }

    return Response.json({
      events: events || [],
      userRole: profile.role
    })
  } catch (err) {
    console.error('Events API error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request) {
  try {
    // Get authenticated user
    const serverClient = await createServerClient()
    const { data: { user }, error: userError } = await serverClient.auth.getUser()
    
    if (userError || !user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get user profile
    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role, approval_status')
      .eq('id', user.id)
      .single()

    if (!profile || !canCreateEvents(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Organizers must be approved before creating events
    if (profile.role === 'organizer' && profile.approval_status !== 'approved') {
      const msg = profile.approval_status === 'rejected'
        ? 'Your organizer application was not approved. Please contact support.'
        : 'Your organizer account is pending approval. You can create events once an admin approves your account.'
      return Response.json({ error: msg }, { status: 403 })
    }

    const body = await request.json()

    // Basic validation
    if (!body.title && !body.name) {
      return Response.json({ error: 'Event name/title is required' }, { status: 400 })
    }
    if (!body.start_date || !body.end_date) {
      return Response.json({ error: 'Start and end date are required' }, { status: 400 })
    }

    // Super admins can assign the event to a specific organizer.
    // Use that organizer's ID as created_by so the event appears on their account.
    const effectiveCreatorId =
      profile.role === 'super_admin' && body.assigned_to
        ? body.assigned_to
        : user.id

    // Validate the assigned organizer exists and has the organizer role.
    if (profile.role === 'super_admin' && body.assigned_to) {
      const { data: assignee } = await adminClient
        .from('user_profiles')
        .select('role')
        .eq('id', body.assigned_to)
        .single()

      if (!assignee || assignee.role !== 'organizer') {
        return Response.json({ error: 'Assigned user is not a valid organizer' }, { status: 400 })
      }
    }

    const eventData = mapPayloadToEventColumns(body, effectiveCreatorId, isAdmin(profile.role))

    const { data: event, error: createError } = await adminClient
      .from('events')
      .insert([eventData])
      .select()
      .single()

    if (createError) {
      console.error('Error creating event:', createError)
      return Response.json({ error: createError.message }, { status: 500 })
    }

    return Response.json({ event }, { status: 201 })
  } catch (err) {
    console.error('Create event error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
