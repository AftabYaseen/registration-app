'use client'

import { useState } from 'react'

const FAQS = [
  {
    q: 'Do I need to connect a payment processor for free events?',
    a: "No. If all your ticket types are free ($0), you don't need to connect Stripe. Attendees can register without any payment.",
  },
  {
    q: 'When do I receive the event registration funds?',
    a: "Funds are deposited to your connected Stripe account according to Stripe's standard payout schedule (typically 2 business days).",
  },
  {
    q: 'Can I offer discount codes?',
    a: "Yes! Go to your Organizer Dashboard and use the Discount Codes feature. You can create percentage or fixed-amount discounts with usage limits and expiration dates.",
  },
  {
    q: 'What if an attendee wants a refund?',
    a: "Since you are the merchant of record, refund requests should be directed to you. You can process refunds through your Stripe dashboard.",
  },
  {
    q: 'Do I need to collect tax?',
    a: "That depends on your local tax laws. The platform provides a tax toggle and rate field, but you are responsible for determining whether tax applies. Consult a tax professional if unsure.",
  },
  {
    q: 'How is the platform service fee calculated?',
    a: "A small percentage is deducted from each event registration payment before funds are deposited to your account. This is shown transparently in your dashboard.",
  },
]

export default function FaqAccordion() {
  const [open, setOpen] = useState(null)

  return (
    <div className="divide-y divide-gray-100">
      {FAQS.map((faq, i) => (
        <div key={i}>
          <button
            onClick={() => setOpen(open === i ? null : i)}
            className="w-full flex items-start justify-between gap-4 py-5 text-left group"
          >
            <span className="text-sm font-semibold text-gray-900 group-hover:text-primary transition-colors leading-snug">
              {faq.q}
            </span>
            <svg
              className={`w-5 h-5 flex-shrink-0 mt-0.5 text-gray-400 transition-transform duration-200 ${open === i ? 'rotate-45' : ''}`}
              fill="none" viewBox="0 0 24 24" stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          </button>
          {open === i && (
            <p className="pb-5 text-sm text-gray-600 leading-relaxed pr-8">{faq.a}</p>
          )}
        </div>
      ))}
    </div>
  )
}
