import { createHmac, timingSafeEqual } from 'crypto'

// Authorize.net JSON API. Production is used only when AUTHORIZE_NET_ENV is
// exactly "production". Card numbers never pass through this module: checkout
// is Accept Hosted, and renewals charge a stored customer profile.
// The JSON API is translated to XML, so key order in each request matters.
// Keys are never logged.

export function anetIsProduction() {
  return process.env.AUTHORIZE_NET_ENV === 'production'
}

export function anetConfigured() {
  return Boolean(process.env.AUTHORIZE_NET_API_LOGIN_ID && process.env.AUTHORIZE_NET_TRANSACTION_KEY)
}

export function anetWebhooksEnabled() {
  return Boolean(process.env.AUTHORIZE_NET_SIGNATURE_KEY)
}

const apiUrl = () => (
  anetIsProduction()
    ? 'https://api.authorize.net/xml/v1/request.api'
    : 'https://apitest.authorize.net/xml/v1/request.api'
)

export const hostedPaymentUrl = () => (
  anetIsProduction()
    ? 'https://accept.authorize.net/payment/payment'
    : 'https://test.authorize.net/payment/payment'
)

export const hostedProfileUrl = () => (
  anetIsProduction()
    ? 'https://accept.authorize.net/customer/manage'
    : 'https://test.authorize.net/customer/manage'
)

export class AnetError extends Error {
  constructor(code, message, unknown = false) {
    super(message)
    this.code = code
    this.unknown = unknown
  }
}

function auth() {
  const name = process.env.AUTHORIZE_NET_API_LOGIN_ID
  const transactionKey = process.env.AUTHORIZE_NET_TRANSACTION_KEY
  if (!name || !transactionKey) {
    throw new AnetError('not_configured', 'Authorize.net keys are not set')
  }
  return { name, transactionKey }
}

function unwrap(json) {
  if (!json || typeof json !== 'object') return json
  const keys = Object.keys(json)
  if (keys.length === 1 && /Response$/.test(keys[0]) && json[keys[0]] && typeof json[keys[0]] === 'object') {
    return json[keys[0]]
  }
  return json
}

async function call(name, body, timeoutMs = 25000) {
  let res
  try {
    res = await fetch(apiUrl(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ [name]: { merchantAuthentication: auth(), ...body } }),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    throw new AnetError('network', `${name}: ${error instanceof Error ? error.name : 'request failed'}`, true)
  }
  if (!res.ok) throw new AnetError(`http_${res.status}`, `${name}: HTTP ${res.status}`, res.status >= 500)
  const text = (await res.text()).replace(/^\uFEFF/, '')
  try {
    return unwrap(JSON.parse(text))
  } catch {
    throw new AnetError('bad_json', `${name}: unreadable response`, true)
  }
}

function ok(envelope) {
  return envelope?.messages?.resultCode === 'Ok'
}

function firstMessage(envelope) {
  return envelope?.messages?.message?.[0] || { code: 'unknown', text: 'No message' }
}

const dollars = (cents) => (cents / 100).toFixed(2)

export function last4Of(masked) {
  const digits = typeof masked === 'string' ? masked.match(/(\d{4})$/)?.[1] : null
  return digits || null
}

export async function hostedPaymentToken(input) {
  const profile = input.customerProfileId
    ? { customerProfileId: input.customerProfileId }
    : (input.createProfile ? { createProfile: true } : undefined)

  const settings = [
    {
      settingName: 'hostedPaymentReturnOptions',
      settingValue: JSON.stringify({
        showReceipt: false,
        url: input.returnUrl,
        urlText: 'Continue',
        cancelUrl: input.cancelUrl,
        cancelUrlText: 'Cancel',
      }),
    },
    { settingName: 'hostedPaymentButtonOptions', settingValue: JSON.stringify({ text: 'Pay' }) },
    {
      settingName: 'hostedPaymentPaymentOptions',
      settingValue: JSON.stringify({ cardCodeRequired: true, showCreditCard: true, showBankAccount: false }),
    },
    { settingName: 'hostedPaymentSecurityOptions', settingValue: JSON.stringify({ captcha: false }) },
    { settingName: 'hostedPaymentBillingAddressOptions', settingValue: JSON.stringify({ show: true, required: false }) },
    {
      settingName: 'hostedPaymentCustomerOptions',
      settingValue: JSON.stringify({
        showEmail: false,
        requiredEmail: false,
        ...(input.customerProfileId ? { addPaymentProfile: true } : {}),
      }),
    },
    { settingName: 'hostedPaymentOrderOptions', settingValue: JSON.stringify({ show: true }) },
  ]

  const transactionRequest = {
    transactionType: input.transactionType || 'authCaptureTransaction',
    amount: dollars(input.amountCents),
    ...(profile ? { profile } : {}),
    order: {
      invoiceNumber: input.invoiceNumber,
      description: String(input.description || '').slice(0, 255),
    },
    ...(input.customer?.email || input.customer?.id
      ? {
          customer: {
            ...(input.customer.id ? { id: String(input.customer.id).slice(0, 20) } : {}),
            ...(input.customer.email ? { email: input.customer.email } : {}),
          },
        }
      : {}),
    ...(input.lineItems?.length ? { lineItems: { lineItem: input.lineItems } } : {}),
    ...(input.tax ? { tax: input.tax } : {}),
    ...(input.duplicateWindowSeconds != null
      ? {
          transactionSettings: {
            setting: [{ settingName: 'duplicateWindow', settingValue: String(input.duplicateWindowSeconds) }],
          },
        }
      : {}),
  }

  const response = await call('getHostedPaymentPageRequest', {
    transactionRequest,
    hostedPaymentSettings: { setting: settings },
  })
  if (!ok(response) || !response.token) {
    const message = firstMessage(response)
    throw new AnetError(message.code, message.text || 'Could not open the payment page')
  }
  return response.token
}

export async function hostedProfileToken(customerProfileId, returnUrl) {
  const response = await call('getHostedProfilePageRequest', {
    customerProfileId,
    hostedProfileSettings: {
      setting: [
        { settingName: 'hostedProfileReturnUrl', settingValue: returnUrl },
        { settingName: 'hostedProfileReturnUrlText', settingValue: 'Back to At The Roc' },
        { settingName: 'hostedProfilePageBorderVisible', settingValue: 'false' },
        { settingName: 'hostedProfileManageOptions', settingValue: 'showPayment' },
      ],
    },
  })
  if (!ok(response) || !response.token) {
    const message = firstMessage(response)
    throw new AnetError(message.code, message.text || 'Could not open the card page')
  }
  return response.token
}

export async function ensureCustomerProfile(merchantCustomerId, email, description) {
  const response = await call('createCustomerProfileRequest', {
    profile: {
      merchantCustomerId: String(merchantCustomerId).slice(0, 20),
      description: String(description || '').slice(0, 255),
      ...(email ? { email } : {}),
    },
  })
  if (ok(response) && response.customerProfileId) return String(response.customerProfileId)
  const message = firstMessage(response)
  const existing = message.code === 'E00039' ? message.text.match(/ID (\d+)/)?.[1] : undefined
  if (existing) return existing
  throw new AnetError(message.code, message.text || 'Could not create a customer profile')
}

export async function profileFromTransaction(transId) {
  const response = await call('createCustomerProfileFromTransactionRequest', { transId })
  if (ok(response) && response.customerProfileId) {
    const list = response.customerPaymentProfileIdList
    const paymentProfileId = Array.isArray(list) ? list[0] : list
    return {
      customerProfileId: String(response.customerProfileId),
      paymentProfileId: paymentProfileId ? String(paymentProfileId) : null,
    }
  }
  const message = firstMessage(response)
  const existing = message.code === 'E00039' ? message.text.match(/ID (\d+)/)?.[1] : undefined
  if (existing) return { customerProfileId: existing, paymentProfileId: null }
  return null
}

export async function savedCards(customerProfileId) {
  const response = await call('getCustomerProfileRequest', {
    customerProfileId,
    unmaskExpirationDate: false,
  })
  if (!ok(response)) {
    const message = firstMessage(response)
    throw new AnetError(message.code, message.text || 'Could not read the customer profile')
  }
  const profiles = response.profile?.paymentProfiles || []
  const list = Array.isArray(profiles) ? profiles : [profiles]
  return list.filter(Boolean).map((profile) => ({
    paymentProfileId: String(profile.customerPaymentProfileId),
    last4: last4Of(profile.payment?.creditCard?.cardNumber),
    isDefault: Boolean(profile.defaultPaymentProfile),
  }))
}

export function chooseCard(cards) {
  return cards.find((card) => card.isDefault) || cards[cards.length - 1] || null
}

export async function transactionDetails(transId) {
  const response = await call('getTransactionDetailsRequest', { transId: String(transId) })
  if (!ok(response) || !response.transaction) {
    const message = firstMessage(response)
    throw new AnetError(message.code, message.text || 'Could not read the transaction')
  }
  const transaction = response.transaction
  const authAmount = Number(transaction.authAmount || 0)
  const settleAmount = Number(transaction.settleAmount || 0)
  return {
    transId: String(transaction.transId),
    status: transaction.transactionStatus || '',
    invoiceNumber: transaction.order?.invoiceNumber || null,
    description: transaction.order?.description || null,
    authAmountCents: Math.round(authAmount * 100),
    settleAmountCents: Math.round(settleAmount * 100),
    last4: last4Of(transaction.payment?.creditCard?.cardNumber),
    customerProfileId: transaction.profile?.customerProfileId ? String(transaction.profile.customerProfileId) : null,
    paymentProfileId: transaction.profile?.customerPaymentProfileId ? String(transaction.profile.customerPaymentProfileId) : null,
    responseCode: transaction.responseCode != null ? Number(transaction.responseCode) : null,
    refTransId: transaction.refTransId ? String(transaction.refTransId) : null,
    transactionType: transaction.transactionType || '',
  }
}

function toSummary(item) {
  return {
    transId: String(item.transId),
    status: item.transactionStatus,
    invoiceNumber: item.invoiceNumber || null,
    amountCents: Math.round(Number(item.settleAmount || 0) * 100),
  }
}

export async function unsettledTransactions() {
  const all = []
  for (let page = 1; page <= 5; page += 1) {
    const response = await call('getUnsettledTransactionListRequest', {
      sorting: { orderBy: 'submitTimeUTC', orderDescending: true },
      paging: { limit: 1000, offset: page },
    })
    if (!ok(response)) {
      if (firstMessage(response).code === 'I00004') break
      const message = firstMessage(response)
      throw new AnetError(message.code, message.text || 'Could not list unsettled transactions')
    }
    const items = response.transactions || []
    const list = Array.isArray(items) ? items : [items]
    all.push(...list.filter(Boolean).map(toSummary))
    if (list.length < 1000) break
  }
  return all
}

function chargeResult(response) {
  const transaction = response?.transactionResponse
  const transId = transaction?.transId && transaction.transId !== '0' ? String(transaction.transId) : null
  const reason = transaction?.errors?.[0]?.errorText
    || transaction?.messages?.[0]?.description
    || firstMessage(response).text
  if (transaction?.responseCode === '1' && transId) {
    return { outcome: 'approved', transId, last4: last4Of(transaction.accountNumber), reason }
  }
  if (transaction?.responseCode === '2') return { outcome: 'declined', transId, reason }
  if (transaction?.responseCode === '4' && transId) return { outcome: 'held', transId, reason }
  return { outcome: 'error', transId, reason }
}

export async function chargeProfile(input) {
  const response = await call('createTransactionRequest', {
    refId: input.invoiceNumber,
    transactionRequest: {
      transactionType: 'authCaptureTransaction',
      amount: dollars(input.amountCents),
      profile: {
        customerProfileId: input.customerProfileId,
        paymentProfile: { paymentProfileId: input.paymentProfileId },
      },
      order: {
        invoiceNumber: input.invoiceNumber,
        description: String(input.description || '').slice(0, 255),
      },
    },
  })
  return chargeResult(response)
}

export async function voidTransaction(transId) {
  const response = await call('createTransactionRequest', {
    transactionRequest: { transactionType: 'voidTransaction', refTransId: String(transId) },
  })
  return chargeResult(response)
}

export async function refundTransaction(transId, amountCents) {
  const response = await call('createTransactionRequest', {
    transactionRequest: {
      transactionType: 'refundTransaction',
      amount: dollars(amountCents),
      refTransId: String(transId),
    },
  })
  return chargeResult(response)
}

// X-ANET-Signature is "sha512=" plus HMAC-SHA512 of the raw body, keyed with the Signature Key.
export function webhookSignatureValid(rawBody, header) {
  const key = process.env.AUTHORIZE_NET_SIGNATURE_KEY
  if (!key || !header) return false
  const given = header.replace(/^sha512=/i, '').trim().toUpperCase()
  if (!/^[0-9A-F]{128}$/.test(given)) return false
  const expected = createHmac('sha512', key).update(rawBody, 'utf8').digest('hex').toUpperCase()
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected))
}
