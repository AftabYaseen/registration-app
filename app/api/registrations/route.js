import { createClient as createServerClient } from '@/lib/supabase/server'
import { sendConfirmationEmail } from '@/lib/email/send'
import { validateAndComputeDiscount } from '@/lib/discounts'
import { anetConfigured } from '@/lib/authorizenet/client'
import { createAdminClient } from '@/lib/supabase/admin'

function generateConfirmationCode() {
  // Nine-character alphanumeric, uppercase. Collision-resistant enough for
  // a single event; the DB also has a unique index that will reject dupes.
  return Math.random().toString(36).substring(2, 11).toUpperCase()
}

// POST /api/registrations
// body: { event_id, items: [{ ticket_type_id, quantity }] }
//
// Validates the event is open, that each requested ticket type belongs
// to the event and has stock, and that the event's overall max_attendees
// cap isn't being exceeded. Then inserts one registration row per item
// and increments ticket_types.quantity_sold for each.
export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const eventId = body.event_id
    const items = Array.isArray(body.items) ? body.items : []
    const attendeeInfo = body.attendee_info || {}
    const customFieldResponses = (body.custom_field_responses && typeof body.custom_field_responses === 'object') ? body.custom_field_responses : null
    const discountCodeInput = (body.discount_code || '').trim()

    if (!eventId) return Response.json({ error: 'Missing event_id' }, { status: 400 })
    if (items.length === 0) return Response.json({ error: 'No tickets selected' }, { status: 400 })

    // Normalise optional attendee fields. Empty arrays/strings become null
    // so we don't write '' to text columns or [] to text[] columns.
    const dietary = Array.isArray(attendeeInfo.dietary_restrictions)
      ? attendeeInfo.dietary_restrictions.map(s => String(s).trim()).filter(Boolean)
      : []
    const accessibility = Array.isArray(attendeeInfo.accessibility_needs)
      ? attendeeInfo.accessibility_needs.map(s => String(s).trim()).filter(Boolean)
      : []
    const specialReq = (attendeeInfo.special_requirements || '').trim() || null
    const emergencyName = (attendeeInfo.emergency_contact_name || '').trim() || null
    const emergencyPhone = (attendeeInfo.emergency_contact_phone || '').trim() || null

    const adminClient = createAdminClient()

    // 1. Load the event and validate it's open for registration
    const { data: event, error: eventError } = await adminClient
      .from('events')
      .select('id, status, max_attendees, registration_start_date, registration_end_date')
      .eq('id', eventId)
      .single()

    if (eventError || !event) {
      return Response.json({ error: 'Event not found' }, { status: 404 })
    }

    if (!['published', 'registration_open'].includes(event.status)) {
      return Response.json({ error: 'Registration is not open for this event' }, { status: 400 })
    }

    const now = new Date()
    if (event.registration_start_date && new Date(event.registration_start_date) > now) {
      return Response.json({ error: 'Registration has not opened yet' }, { status: 400 })
    }
    if (event.registration_end_date && new Date(event.registration_end_date) < now) {
      return Response.json({ error: 'Registration has closed' }, { status: 400 })
    }

    // 2. Load the ticket types and validate stock + ownership
    const ticketIds = [...new Set(items.map(i => i.ticket_type_id))]
    const { data: ticketTypes, error: ticketError } = await adminClient
      .from('ticket_types')
      .select('id, event_id, name, price, quantity_available, quantity_sold, is_active')
      .in('id', ticketIds)

    if (ticketError) {
      return Response.json({ error: ticketError.message }, { status: 500 })
    }

    const ticketById = Object.fromEntries((ticketTypes || []).map(t => [t.id, t]))
    let totalSeats = 0

    for (const item of items) {
      const tt = ticketById[item.ticket_type_id]
      if (!tt) {
        return Response.json({ error: 'Unknown ticket type' }, { status: 400 })
      }
      if (tt.event_id !== eventId) {
        return Response.json({ error: 'Ticket type does not belong to this event' }, { status: 400 })
      }
      if (tt.is_active === false) {
        return Response.json({ error: `Ticket "${tt.name}" is no longer available` }, { status: 400 })
      }
      const qty = Number(item.quantity) || 0
      if (qty <= 0) {
        return Response.json({ error: 'Quantity must be positive' }, { status: 400 })
      }
      if (tt.quantity_available != null) {
        const remaining = tt.quantity_available - (tt.quantity_sold || 0)
        if (qty > remaining) {
          return Response.json({
            error: `Only ${remaining} ticket(s) left for "${tt.name}"`
          }, { status: 400 })
        }
      }
      totalSeats += qty
    }

    // 3. Enforce event-level capacity cap if set
    if (event.max_attendees != null) {
      const { count: existingCount, error: countError } = await adminClient
        .from('registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', eventId)
        .neq('status', 'cancelled')
      if (countError) {
        console.error('Registration count error:', countError)
      } else {
        const sumQty = (existingCount || 0) + totalSeats
        if (sumQty > event.max_attendees) {
          const remaining = Math.max(0, event.max_attendees - (existingCount || 0))
          return Response.json({
            error: remaining > 0
              ? `Only ${remaining} seat(s) left for this event`
              : 'This event is fully booked'
          }, { status: 400 })
        }
      }
    }

    // 3b. If a discount code was provided, validate it server-side
    // (never trust a client-supplied amount). On success we get a
    // per-item map of discount amounts to apply below.
    let discountResult = null
    if (discountCodeInput) {
      const r = await validateAndComputeDiscount({
        adminClient,
        eventId,
        code: discountCodeInput,
        items,
        ticketById
      })
      if (!r.valid) {
        return Response.json({ error: r.error }, { status: 400 })
      }
      discountResult = r
    }

    const perItemDiscount = {} // ticket_type_id -> per-row discount amount
    if (discountResult) {
      for (const p of discountResult.discount.perItem) {
        perItemDiscount[p.ticket_type_id] = (perItemDiscount[p.ticket_type_id] || 0) + (p.discount || 0)
      }
    }

    // 3c. Validate add-ons against the database. Client prices are ignored.
    const addonIds = [...new Set((Array.isArray(body.addon_ids) ? body.addon_ids : []).filter(Boolean))]
    let selectedAddons = []
    if (addonIds.length) {
      const { data: addonRows, error: addonError } = await adminClient
        .from('event_addons')
        .select('id, name, price, quantity_available, quantity_sold')
        .eq('event_id', eventId)
        .in('id', addonIds)
      if (addonError) return Response.json({ error: addonError.message }, { status: 500 })
      if (!addonRows || addonRows.length !== addonIds.length) {
        return Response.json({ error: 'One or more add-ons are not available' }, { status: 400 })
      }
      for (const addon of addonRows) {
        if (addon.quantity_available != null && (addon.quantity_available - (addon.quantity_sold || 0)) < 1) {
          return Response.json({ error: `Add-on "${addon.name}" is sold out` }, { status: 400 })
        }
      }
      selectedAddons = addonRows.map((addon) => ({
        id: addon.id,
        name: addon.name,
        price: Number(addon.price) || 0,
      }))
    }
    const addonTotal = selectedAddons.reduce((sum, addon) => sum + addon.price, 0)

    // 4. Determine if payment is needed. Ticket payments use the platform account.
    const grandTotal = items.reduce((sum, item) => {
      const tt = ticketById[item.ticket_type_id]
      const qty = Number(item.quantity) || 0
      const subtotal = (Number(tt.price) || 0) * qty
      const itemDiscount = perItemDiscount[item.ticket_type_id] || 0
      return sum + Math.max(0, subtotal - itemDiscount)
    }, 0) + addonTotal

    const needsPayment = grandTotal > 0

    if (needsPayment && !anetConfigured()) {
      return Response.json({
        error: 'Payments are temporarily unavailable. Please try again later.'
      }, { status: 503 })
    }

    // 5. Atomically claim seats before inserting registrations (optimistic locking).
    // Each UPDATE matches only if quantity_sold hasn't changed since our read — a
    // concurrent request that already incremented will match 0 rows, returning an
    // explicit "sold out" error instead of silently overselling.
    const claimedTicketIds = []
    for (const item of items) {
      const tt = ticketById[item.ticket_type_id]
      const qty = Number(item.quantity) || 0
      const currentSold = tt.quantity_sold || 0
      const newSold = currentSold + qty

      const { data: claimed, error: claimError } = await adminClient
        .from('ticket_types')
        .update({ quantity_sold: newSold })
        .eq('id', item.ticket_type_id)
        .eq('quantity_sold', currentSold) // optimistic lock: only update if unchanged
        .select('id')

      if (claimError || !claimed || claimed.length === 0) {
        // Another request already took seats — release any we already claimed
        for (const cid of claimedTicketIds) {
          const prev = ticketById[cid]
          await adminClient
            .from('ticket_types')
            .update({ quantity_sold: Math.max(0, (prev.quantity_sold || 0)) })
            .eq('id', cid)
            .eq('quantity_sold', (prev.quantity_sold || 0) + (items.find(i => i.ticket_type_id === cid) ? Number(items.find(i => i.ticket_type_id === cid).quantity) || 0 : 0))
        }
        const remaining = tt.quantity_available != null
          ? Math.max(0, tt.quantity_available - currentSold)
          : null
        return Response.json({
          error: remaining === 0
            ? `"${tt.name}" just sold out — please try again`
            : `Ticket "${tt.name}" was just updated — please refresh and try again`
        }, { status: 409 })
      }
      claimedTicketIds.push(item.ticket_type_id)
    }

    // 5b. Atomically claim one use of the discount code (if any).
    if (discountResult) {
      const codeRow = discountResult.codeRow
      const currentUses = codeRow.current_uses || 0
      const { data: codeClaimed, error: codeClaimError } = await adminClient
        .from('discount_codes')
        .update({ current_uses: currentUses + 1 })
        .eq('id', codeRow.id)
        .eq('current_uses', currentUses)
        .select('id')

      if (codeClaimError || !codeClaimed || codeClaimed.length === 0) {
        // Code was maxed out between our validate call and now — release seat claims
        for (const item of items) {
          const tt = ticketById[item.ticket_type_id]
          const qty = Number(item.quantity) || 0
          await adminClient
            .from('ticket_types')
            .update({ quantity_sold: Math.max(0, (tt.quantity_sold || 0)) })
            .eq('id', item.ticket_type_id)
            .eq('quantity_sold', (tt.quantity_sold || 0) + qty)
        }
        return Response.json({ error: 'Discount code just reached its usage limit — please try again without it' }, { status: 409 })
      }
    }

    // 5c. Claim one of each selected add-on.
    const claimedAddons = []
    for (const addon of selectedAddons) {
      const source = (await adminClient.from('event_addons').select('quantity_sold').eq('id', addon.id).single()).data
      const current = source?.quantity_sold || 0
      const { data: claimedAddon } = await adminClient
        .from('event_addons')
        .update({ quantity_sold: current + 1 })
        .eq('id', addon.id)
        .eq('quantity_sold', current)
        .select('id')
      if (!claimedAddon?.length) {
        for (const previous of claimedAddons) {
          await adminClient.from('event_addons').update({ quantity_sold: previous.quantity_sold }).eq('id', previous.id)
        }
        return Response.json({ error: `Add-on "${addon.name}" just sold out` }, { status: 409 })
      }
      claimedAddons.push({ id: addon.id, quantity_sold: current })
    }

    // 6. Insert registrations (seats and discount use already claimed above)
    const rows = items.map((item, index) => {
      const tt = ticketById[item.ticket_type_id]
      const qty = Number(item.quantity) || 0
      const subtotal = (Number(tt.price) || 0) * qty
      const itemDiscount = perItemDiscount[item.ticket_type_id] || 0
      const responses = { ...(customFieldResponses || {}) }
      if (index === 0 && selectedAddons.length) responses.selected_addons = selectedAddons
      return {
        event_id: eventId,
        user_id: user.id,
        ticket_type_id: item.ticket_type_id,
        quantity: qty,
        total_amount: Math.max(0, subtotal - itemDiscount) + (index === 0 ? addonTotal : 0),
        status: needsPayment ? 'pending' : 'confirmed',
        payment_status: needsPayment ? 'pending_payment' : 'free',
        confirmation_code: generateConfirmationCode(),
        dietary_restrictions: dietary.length ? dietary : null,
        accessibility_needs: accessibility.length ? accessibility : null,
        special_requirements: specialReq,
        emergency_contact_name: emergencyName,
        emergency_contact_phone: emergencyPhone,
        discount_code: discountResult ? discountResult.codeRow.code : null,
        discount_amount: itemDiscount > 0 ? itemDiscount : null,
        custom_field_responses: responses
      }
    })

    const { data: created, error: insertError } = await adminClient
      .from('registrations')
      .insert(rows)
      .select()

    if (insertError) {
      console.error('Registration insert error:', insertError)
      // Best-effort rollback of claimed seats
      for (const item of items) {
        const tt = ticketById[item.ticket_type_id]
        const qty = Number(item.quantity) || 0
        await adminClient
          .from('ticket_types')
          .update({ quantity_sold: Math.max(0, (tt.quantity_sold || 0)) })
          .eq('id', item.ticket_type_id)
          .eq('quantity_sold', (tt.quantity_sold || 0) + qty)
      }
      if (discountResult) {
        const codeRow = discountResult.codeRow
        await adminClient
          .from('discount_codes')
          .update({ current_uses: Math.max(0, (codeRow.current_uses || 0)) })
          .eq('id', codeRow.id)
          .eq('current_uses', (codeRow.current_uses || 0) + 1)
      }
      for (const addon of claimedAddons) {
        await adminClient.from('event_addons').update({ quantity_sold: addon.quantity_sold }).eq('id', addon.id)
      }
      return Response.json({ error: insertError.message }, { status: 500 })
    }

    // 7. For paid tickets, return early — the webhook will confirm + email
    if (needsPayment) {
      return Response.json({
        registrations: created,
        requires_payment: true,
        payment_processor: 'authorizenet'
      }, { status: 201 })
    }

    // 8. For free tickets, send confirmation email immediately
    try {
      const [{ data: eventForEmail }, { data: profile }] = await Promise.all([
        adminClient
          .from('events')
          .select('id, title, start_date, end_date, venue_name, venue_city, venue_country, is_virtual, virtual_platform')
          .eq('id', eventId)
          .single(),
        adminClient
          .from('user_profiles')
          .select('email')
          .eq('id', user.id)
          .single()
      ])

      const recipient = profile?.email || user.email
      if (recipient && created?.length > 0) {
        const first = created[0]
        const ticket = ticketById[first.ticket_type_id]
        const origin = new URL(request.url).origin
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || origin
        await sendConfirmationEmail({
          to: recipient,
          registration: first,
          event: eventForEmail,
          ticketType: ticket,
          appUrl
        })
      }
    } catch (emailErr) {
      console.error('[email] confirmation send failed (registration still succeeded):', emailErr)
    }

    return Response.json({ registrations: created, requires_payment: false }, { status: 201 })
  } catch (err) {
    console.error('Registrations POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
