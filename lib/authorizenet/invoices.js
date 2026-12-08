import { randomBytes } from 'crypto'

// Every charge this app creates carries ROC- so the shared Authorize.net account
// (also used by Coupersville and FairGround) can be filtered before we act.
export const APP_PREFIX = 'ROC-'
export const TEST_PREFIX = 'ROC-TEST-'
export const TEST_DESCRIPTION = 'Registration app admin test charge'
export const TEST_CENTS = 100
export const TEST_HOURLY_LIMIT = 5

const TEST_INVOICE_RE = /^ROC-TEST-[A-F0-9]{11}$/

export function isAppInvoice(value) {
  return typeof value === 'string' && value.toUpperCase().startsWith(APP_PREFIX)
}

export function isTestInvoice(value) {
  return typeof value === 'string' && TEST_INVOICE_RE.test(value.toUpperCase())
}

// Authorize.net invoiceNumber and refId are limited to 20 characters.
export function newInvoice(purpose) {
  if (purpose === 'test') {
    const invoice = `${TEST_PREFIX}${randomBytes(6).toString('hex').slice(0, 11).toUpperCase()}`
    if (!isTestInvoice(invoice) || invoice.length !== 20) {
      throw new Error('Could not build a test invoice number')
    }
    return invoice
  }
  const tag = { ticket: 'T', plan: 'P', slot: 'S', renewal: 'R' }[purpose]
  if (!tag) throw new Error('Unknown invoice purpose')
  const invoice = `ROC-${tag}${randomBytes(8).toString('hex').slice(0, 15).toUpperCase()}`
  if (!isAppInvoice(invoice) || invoice.length !== 20) {
    throw new Error('Could not build an invoice number')
  }
  return invoice
}
