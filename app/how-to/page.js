import Link from 'next/link'

export const metadata = {
  title: 'How To Guide | At The Roc',
}

function Step({ number, title, description, details, color = 'primary' }) {
  const colors = {
    primary: 'bg-primary/10 text-primary border-primary/20',
    blue: 'bg-blue-50 text-blue-600 border-blue-200',
    green: 'bg-green-50 text-green-600 border-green-200',
    amber: 'bg-amber-50 text-amber-600 border-amber-200',
    purple: 'bg-purple-50 text-purple-600 border-purple-200',
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-200',
  }

  return (
    <div className="flex gap-4 items-start">
      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 border ${colors[color]}`}>
        {number}
      </div>
      <div className="flex-1 pb-8 border-b border-gray-100 last:border-0">
        <h3 className="font-semibold text-gray-900 text-lg">{title}</h3>
        <p className="text-gray-600 mt-1">{description}</p>
        {details && (
          <div className="mt-3 bg-gray-50 rounded-lg p-4">
            <ul className="space-y-2 text-sm text-gray-700">
              {details.map((d, i) => (
                <li key={i} className="flex gap-2 items-start">
                  <span className="text-primary mt-0.5">•</span>
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function SectionCard({ title, children, icon }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex items-center gap-3">
        {icon && <span className="text-2xl">{icon}</span>}
        <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      </div>
      <div className="p-6">{children}</div>
    </div>
  )
}

export default function HowToPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <Link href="/" className="text-sm text-primary hover:underline mb-3 inline-block">
            &larr; Back to Home
          </Link>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">How It Works</h1>
          <p className="text-lg text-gray-600 mt-2">
            Everything you need to know about using At The Roc — from getting started
            to accepting payments for your events.
          </p>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">

        {/* Overview */}
        <div className="bg-gradient-to-r from-primary/5 to-secondary/5 rounded-2xl p-6 border border-primary/10">
          <h2 className="text-lg font-bold text-gray-900 mb-3">The Big Picture</h2>
          <p className="text-gray-700 leading-relaxed">
            At The Roc is a platform that sells app access and services. Organizers use the platform
            to create events, manage registrations, and accept payments through their own payment processor.
            Event funds flow directly to the organizer — the platform is not the merchant of record for event payments.
          </p>
          <div className="mt-4 grid sm:grid-cols-4 gap-3">
            {[
              { step: '01', label: 'Sign Up', desc: 'Buy app membership' },
              { step: '02', label: 'Set Up', desc: 'Become an organizer' },
              { step: '03', label: 'Connect', desc: 'Link payment processor' },
              { step: '04', label: 'Go Live', desc: 'Attendees pay you directly' },
            ].map(s => (
              <div key={s.step} className="bg-white rounded-xl p-3 text-center border border-gray-200">
                <div className="text-xs font-bold text-primary mb-1">{s.step}</div>
                <div className="font-semibold text-gray-900 text-sm">{s.label}</div>
                <div className="text-xs text-gray-500">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* For Attendees */}
        <SectionCard title="For Attendees" icon="🎟️">
          <div className="space-y-1">
            <Step
              number="1" color="blue"
              title="Browse Events"
              description="Visit the Browse page to discover upcoming events. Filter by type, location, or keyword."
            />
            <Step
              number="2" color="blue"
              title="Select Tickets"
              description="Choose the ticket type(s) and quantity you want. You'll see the price breakdown including any applicable taxes."
              details={[
                'Free events don\'t require payment — just register.',
                'Paid events show the subtotal, any discounts, and tax (if the organizer applies it).',
              ]}
            />
            <Step
              number="3" color="blue"
              title="Complete Registration"
              description="Sign in (or create an account) and complete payment if required. You'll receive a confirmation email with your registration details."
              details={[
                'Your payment goes directly to the event organizer through their payment processor.',
                'For refund or cancellation requests, contact the event organizer directly.',
              ]}
            />
          </div>
        </SectionCard>

        {/* For Organizers */}
        <SectionCard title="For Organizers" icon="📋">
          <div className="space-y-1">
            <Step
              number="1" color="green"
              title="Get Your Membership"
              description="Sign up for a membership to access the platform's event management tools."
            />
            <Step
              number="2" color="green"
              title="Complete Your Organizer Profile"
              description="Set up your organization name, contact information, and support details. This information appears on your event pages."
            />
            <Step
              number="3" color="green"
              title="Connect Your Payment Processor"
              description="Go to Settings and connect your Stripe account. This is required before you can publish paid events."
              details={[
                'Click "Connect Stripe Account" in your Settings page.',
                'You\'ll be redirected to Stripe to complete the onboarding process.',
                'Once connected, registration payments will be deposited directly into your Stripe account.',
                'A small platform service fee is deducted automatically.',
              ]}
            />
            <Step
              number="4" color="green"
              title="Create Your Event"
              description="Fill in your event details — title, date, venue, description, and images. Set up ticket types with pricing."
              details={[
                'You can create multiple ticket types (e.g., General, VIP, Early Bird).',
                'Set prices for each ticket type, or leave at $0 for free events.',
                'Set registration open/close dates and maximum capacity.',
              ]}
            />
            <Step
              number="5" color="green"
              title="Configure Tax (Optional)"
              description="If your local requirements call for it, enable the tax toggle and set your tax rate and label."
              details={[
                'Use the "Apply tax?" toggle in the event creation form.',
                'Enter your tax rate (e.g., 8.25%) and a label (e.g., "Sales Tax").',
                'The tax line will appear on the attendee\'s checkout summary.',
                'You are responsible for determining whether tax applies and for remitting it.',
                'Check your local requirements before collecting tax.',
              ]}
            />
            <Step
              number="6" color="green"
              title="Publish & Manage"
              description="Your event goes live immediately. Monitor registrations, manage attendees, and create discount codes from your dashboard."
            />
          </div>
        </SectionCard>

        {/* Payment Flow */}
        <SectionCard title="How Payments Work" icon="💳">
          <div className="space-y-6">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
                <h3 className="font-bold text-blue-900 mb-2">Platform Fees</h3>
                <p className="text-blue-800 text-sm leading-relaxed">
                  Your subscription and setup/maintenance fees are paid to the platform for app access
                  and services. The platform is the merchant for these charges.
                </p>
              </div>
              <div className="bg-green-50 border border-green-200 rounded-xl p-5">
                <h3 className="font-bold text-green-900 mb-2">Event Registration Payments</h3>
                <p className="text-green-800 text-sm leading-relaxed">
                  When attendees pay for your event, funds flow through your connected Stripe account
                  and are deposited directly to you. The platform does not receive or hold these funds.
                </p>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
              <h3 className="font-bold text-amber-900 mb-2">Platform Service Fee</h3>
              <p className="text-amber-800 text-sm leading-relaxed">
                A small percentage service fee is automatically deducted from each event registration payment.
                This fee covers payment processing infrastructure and platform services. The fee is deducted
                before funds are deposited to your account — you don&apos;t need to send it separately.
              </p>
            </div>
          </div>
        </SectionCard>

        {/* Tax Guide */}
        <SectionCard title="Tax Configuration Guide" icon="📊">
          <div className="space-y-4">
            <p className="text-gray-700">
              The platform provides an optional tax field and toggle. Here&apos;s how to use it:
            </p>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="border border-gray-200 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-4 bg-green-500 rounded-full relative">
                    <div className="absolute right-0.5 top-0.5 w-3 h-3 bg-white rounded-full" />
                  </div>
                  <span className="font-semibold text-gray-900">Tax ON</span>
                </div>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• Tax line added to registration checkout</li>
                  <li>• Tax rate and label shown to attendees</li>
                  <li>• Total includes subtotal + tax</li>
                  <li>• Organizer collects and remits tax</li>
                </ul>
              </div>
              <div className="border border-gray-200 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-4 bg-gray-300 rounded-full relative">
                    <div className="absolute left-0.5 top-0.5 w-3 h-3 bg-white rounded-full" />
                  </div>
                  <span className="font-semibold text-gray-900">Tax OFF</span>
                </div>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• No tax line shown</li>
                  <li>• Attendees pay the ticket price only</li>
                  <li>• Default for new events</li>
                </ul>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <p className="text-amber-900 text-sm">
                <strong>Important:</strong> The platform does not provide tax advice. Check your local requirements
                before collecting tax. You are responsible for determining whether tax applies and for
                configuring the correct rate. Consult a qualified tax professional for guidance.
              </p>
            </div>
          </div>
        </SectionCard>

        {/* Responsibility Matrix */}
        <SectionCard title="Who Handles What" icon="📌">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 pr-4 font-semibold text-gray-900">Area</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-900">Platform</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-900">Organizer</th>
                  <th className="text-left py-3 pl-4 font-semibold text-gray-900">Processor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                <tr>
                  <td className="py-3 pr-4 font-medium text-gray-700">App access fees</td>
                  <td className="py-3 px-4 text-gray-600">Collects subscription + setup fees</td>
                  <td className="py-3 px-4 text-gray-600">Pays platform fees</td>
                  <td className="py-3 pl-4 text-gray-400">—</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-gray-700">Event creation</td>
                  <td className="py-3 px-4 text-gray-600">Provides tools &amp; registration setup</td>
                  <td className="py-3 px-4 text-gray-600">Creates events &amp; manages content</td>
                  <td className="py-3 pl-4 text-gray-400">—</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-gray-700">Event payments</td>
                  <td className="py-3 px-4 text-gray-600">Does not receive or settle</td>
                  <td className="py-3 px-4 text-gray-600">Connects account &amp; receives funds</td>
                  <td className="py-3 pl-4 text-gray-600">Processes &amp; deposits</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-gray-700">Tax</td>
                  <td className="py-3 px-4 text-gray-600">Provides optional field &amp; reminder</td>
                  <td className="py-3 px-4 text-gray-600">Decides if tax applies &amp; configures</td>
                  <td className="py-3 pl-4 text-gray-600">May process tax details</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-gray-700">Refunds &amp; disputes</td>
                  <td className="py-3 px-4 text-gray-600">Supports app workflow questions</td>
                  <td className="py-3 px-4 text-gray-600">Handles attendee/event policies</td>
                  <td className="py-3 pl-4 text-gray-600">Handles chargebacks &amp; settlement</td>
                </tr>
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* FAQ */}
        <SectionCard title="Frequently Asked Questions" icon="❓">
          <div className="space-y-6">
            {[
              {
                q: 'Do I need to connect a payment processor for free events?',
                a: 'No. If all your ticket types are free ($0), you don\'t need to connect Stripe. Attendees can register without any payment.',
              },
              {
                q: 'When do I receive the event registration funds?',
                a: 'Funds are deposited to your connected Stripe account according to Stripe\'s standard payout schedule (typically 2 business days).',
              },
              {
                q: 'Can I offer discount codes?',
                a: 'Yes! Go to your Organizer Dashboard and use the Discount Codes feature. You can create percentage or fixed-amount discounts with usage limits and expiration dates.',
              },
              {
                q: 'What if an attendee wants a refund?',
                a: 'Since you are the merchant of record, refund requests should be directed to you. You can process refunds through your Stripe dashboard.',
              },
              {
                q: 'Do I need to collect tax?',
                a: 'That depends on your local tax laws. The platform provides a tax toggle and rate field, but you are responsible for determining whether tax applies. Consult a tax professional if unsure.',
              },
              {
                q: 'How is the platform service fee calculated?',
                a: 'A small percentage is deducted from each event registration payment before the funds are deposited to your account. This is shown transparently in your dashboard.',
              },
            ].map((faq, i) => (
              <div key={i}>
                <h3 className="font-semibold text-gray-900">{faq.q}</h3>
                <p className="text-gray-600 mt-1 text-sm">{faq.a}</p>
              </div>
            ))}
          </div>
        </SectionCard>

        {/* CTA */}
        <div className="text-center py-8">
          <p className="text-gray-600 mb-4">Ready to get started?</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/register" className="btn-primary px-6 py-3 rounded-xl font-semibold text-sm bg-primary text-white hover:bg-primary/90 transition-colors inline-block">
              Sign Up Free
            </Link>
            <Link href="/browse" className="btn-outline px-6 py-3 rounded-xl font-semibold text-sm border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors inline-block">
              Browse Events
            </Link>
            <Link href="/terms" className="px-6 py-3 rounded-xl font-semibold text-sm text-gray-500 hover:text-gray-700 transition-colors inline-block">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
