// Server-only discount-code helpers. Looks up a code, checks all the
// gate conditions, and computes the final discount amount for a given
// set of cart items. Used by both /api/discount-codes/validate (to
// preview a discount) and /api/registrations (to apply it on submit).

// Returns:
//   { valid: true, codeRow, discount: { amount, applicableSubtotal,
//     grandSubtotal, finalTotal, perItem: [{ ticket_type_id, subtotal,
//     discount, total }] }}
//   or
//   { valid: false, error: 'human readable reason' }
export async function validateAndComputeDiscount({
  adminClient,
  eventId,
  code,
  items,
  ticketById
}) {
  const trimmed = (code || '').trim()
  if (!trimmed) return { valid: false, error: 'No code provided' }

  // Codes are conventionally case-insensitive
  const { data: codeRow, error: lookupError } = await adminClient
    .from('discount_codes')
    .select('*')
    .ilike('code', trimmed)
    .eq('event_id', eventId)
    .maybeSingle()

  if (lookupError) {
    console.error('Discount lookup error:', lookupError)
    return { valid: false, error: 'Could not check this code' }
  }
  if (!codeRow) return { valid: false, error: 'Code not found for this event' }
  if (codeRow.is_active === false) return { valid: false, error: 'This code is no longer active' }

  const now = new Date()
  if (codeRow.valid_from && new Date(codeRow.valid_from) > now) {
    return { valid: false, error: 'This code is not yet active' }
  }
  if (codeRow.valid_until && new Date(codeRow.valid_until) < now) {
    return { valid: false, error: 'This code has expired' }
  }
  if (codeRow.max_uses != null && (codeRow.current_uses || 0) >= codeRow.max_uses) {
    return { valid: false, error: 'This code has reached its usage limit' }
  }

  // Build the per-item subtotal table. If the code restricts to specific
  // ticket types, only those items contribute to the applicable subtotal.
  const restrictTo = Array.isArray(codeRow.applicable_ticket_types) && codeRow.applicable_ticket_types.length > 0
    ? new Set(codeRow.applicable_ticket_types)
    : null

  const perItem = items.map((item) => {
    const tt = ticketById[item.ticket_type_id]
    const qty = Number(item.quantity) || 0
    const price = Number(tt?.price) || 0
    const subtotal = price * qty
    const eligible = !restrictTo || restrictTo.has(item.ticket_type_id)
    return { ticket_type_id: item.ticket_type_id, subtotal, eligible }
  })

  const grandSubtotal = perItem.reduce((s, x) => s + x.subtotal, 0)
  const applicableSubtotal = perItem.reduce((s, x) => s + (x.eligible ? x.subtotal : 0), 0)

  if (codeRow.min_order_amount != null && grandSubtotal < Number(codeRow.min_order_amount)) {
    return { valid: false, error: `Minimum order of ${codeRow.min_order_amount} required for this code` }
  }
  if (applicableSubtotal <= 0) {
    return { valid: false, error: 'This code does not apply to the selected tickets' }
  }

  // Compute raw discount
  let rawDiscount
  if (codeRow.discount_type === 'percentage') {
    rawDiscount = (applicableSubtotal * Number(codeRow.discount_value)) / 100
  } else {
    rawDiscount = Number(codeRow.discount_value) || 0
    // Fixed discount can't exceed what it applies to
    rawDiscount = Math.min(rawDiscount, applicableSubtotal)
  }

  // Cap with max_discount_amount if set
  if (codeRow.max_discount_amount != null) {
    rawDiscount = Math.min(rawDiscount, Number(codeRow.max_discount_amount))
  }

  const amount = Math.round(rawDiscount * 100) / 100
  if (amount <= 0) {
    return { valid: false, error: 'This code yields no discount on the current selection' }
  }

  // Distribute discount proportionally across eligible items. The last
  // eligible item absorbs the rounding remainder so SUM(per-item total)
  // matches finalTotal exactly.
  let remaining = amount
  const eligibleItems = perItem.filter(p => p.eligible)
  const perItemOut = perItem.map(p => ({ ...p, discount: 0, total: p.subtotal }))

  for (let i = 0; i < eligibleItems.length; i++) {
    const isLast = i === eligibleItems.length - 1
    const p = eligibleItems[i]
    let itemDiscount
    if (isLast) {
      itemDiscount = Math.max(0, Math.round(remaining * 100) / 100)
    } else {
      const share = (p.subtotal / applicableSubtotal) * amount
      itemDiscount = Math.round(share * 100) / 100
      remaining -= itemDiscount
    }
    const idx = perItemOut.findIndex(x => x.ticket_type_id === p.ticket_type_id && x.discount === 0)
    if (idx >= 0) {
      perItemOut[idx].discount = itemDiscount
      perItemOut[idx].total = Math.max(0, perItemOut[idx].subtotal - itemDiscount)
    }
  }

  return {
    valid: true,
    codeRow,
    discount: {
      amount,
      applicableSubtotal,
      grandSubtotal,
      finalTotal: Math.max(0, grandSubtotal - amount),
      perItem: perItemOut
    }
  }
}
