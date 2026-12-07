// One payments row per Authorize.net transaction. registration_id stays null for
// plan, slot, renewal, test, and reversal rows (the migration makes that column nullable).

export async function recordLedger(admin, row) {
  const dollars = (Number(row.amountCents) / 100).toFixed(2)
  const payload = {
    registration_id: row.registrationId || null,
    organization_id: row.organizationId || null,
    amount: dollars,
    currency: 'USD',
    payment_method: 'card',
    payment_processor: 'authorizenet',
    processor_transaction_id: row.transId,
    status: row.status,
    discount_amount: row.discountAmount || 0,
    fee_amount: 0,
    net_amount: dollars,
    processed_at: new Date().toISOString(),
    refunded_at: row.status === 'refunded' ? new Date().toISOString() : null,
    refund_amount: row.status === 'refunded' ? dollars : null,
    invoice_number: row.invoiceNumber || null,
    description: String(row.description || '').slice(0, 255),
    kind: row.kind,
    metadata: row.metadata || {},
  }
  const { error } = await admin.from('payments').upsert(payload, {
    onConflict: 'processor_transaction_id',
    ignoreDuplicates: true,
  })
  if (error) console.error('[payments] ledger insert failed:', error.message)
  return !error
}
