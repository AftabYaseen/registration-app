import Link from 'next/link'
import SiteFooter from '@/components/ui/SiteFooter'
import FaqAccordion from '@/components/ui/FaqAccordion'

export const metadata = {
  title: 'How It Works — At The Roc',
}

// ── Timeline step ──────────────────────────────────────────────────────────────
function Step({ number, title, description, details, last = false }) {
  return (
    <div className="flex gap-5">
      {/* Connector line + circle */}
      <div className="flex flex-col items-center">
        <div className="w-9 h-9 rounded-full border-2 flex items-center justify-center text-sm font-bold flex-shrink-0 bg-white z-10"
          style={{ borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}>
          {number}
        </div>
        {!last && <div className="w-px flex-1 mt-2" style={{ background: 'color-mix(in srgb, var(--color-primary) 20%, #e5e7eb)' }} />}
      </div>
      {/* Content */}
      <div className={`flex-1 pb-10 ${last ? '' : ''}`}>
        <h3 className="font-semibold text-gray-900 text-base leading-snug">{title}</h3>
        <p className="text-gray-500 text-sm mt-1 leading-relaxed">{description}</p>
        {details && (
          <ul className="mt-3 space-y-1.5">
            {details.map((d, i) => (
              <li key={i} className="flex gap-2 text-sm text-gray-600">
                <span className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: 'var(--color-primary)' }} />
                {d}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// ── Section wrapper ────────────────────────────────────────────────────────────
function Section({ title, label, children }) {
  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <span className="text-xs font-semibold uppercase tracking-widest px-2.5 py-1 rounded-full text-white"
          style={{ background: 'var(--color-primary)' }}>
          {label}
        </span>
        <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      </div>
      {children}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

export default function HowToPage() {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">

      {/* Page header — server-safe, no auth needed */}
      <header className="bg-white/95 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <Link href="/" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: 'var(--color-primary)' }}>
                <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                </svg>
              </div>
              <span className="text-xl font-bold text-gray-900">At The Roc</span>
            </Link>
            <nav className="hidden md:flex items-center gap-7">
              {[
                { href: '/browse',   label: 'Browse Events' },
                { href: '/how-to',   label: 'How It Works' },
                { href: '/#pricing', label: 'Pricing' },
                { href: '/contact',  label: 'Contact' },
              ].map(({ href, label }) => (
                <Link key={href} href={href} className="text-sm font-medium text-gray-600 hover:text-primary transition-colors">{label}</Link>
              ))}
            </nav>
            <div className="flex items-center gap-3">
              <Link href="/login" className="hidden sm:inline-block text-sm font-medium text-gray-700 hover:text-primary transition-colors">Sign In</Link>
              <Link href="/register" className="px-4 py-2 text-sm font-semibold text-white rounded-lg hover:brightness-110 transition-all" style={{ background: 'var(--color-primary)' }}>
                Sign Up Free
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Dark title strip */}
      <div className="bg-gray-950 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--color-primary)' }}>
            Guide
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">How It Works</h1>
          <p className="text-gray-300 text-lg max-w-xl leading-relaxed">
            From signing up to your first sold-out event — everything you need to know in one place.
          </p>

          {/* 4-step overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-10">
            {[
              { step: '01', label: 'Sign Up',   desc: 'Buy app membership' },
              { step: '02', label: 'Set Up',    desc: 'Become an organizer' },
              { step: '03', label: 'Price',    desc: 'Set tickets and add-ons' },
              { step: '04', label: 'Go Live',   desc: 'Attendees pay on the platform' },
            ].map((s) => (
              <div key={s.step} className="bg-white/10 border border-white/15 rounded-xl p-4 backdrop-blur-sm">
                <p className="text-xs font-bold mb-1" style={{ color: 'var(--color-primary)' }}>{s.step}</p>
                <p className="font-semibold text-white text-sm">{s.label}</p>
                <p className="text-xs text-gray-400 mt-0.5">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <main id="main-content" className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 space-y-14">

        {/* For Attendees */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
          <Section label="Attendees" title="Registering for an event">
            <Step number="1" title="Browse Events"
              description="Visit the Browse page to discover upcoming events. Filter by type, location, or keyword." />
            <Step number="2" title="Select Tickets"
              description="Choose the ticket type(s) and quantity you want. You'll see the full price breakdown including any applicable taxes."
              details={[
                "Free events don't require payment — just register.",
                'Paid events show subtotal, any discounts, and tax (if the organizer applies it).',
              ]} />
            <Step number="3" title="Complete Registration" last
              description="Sign in (or create an account) and complete payment. You'll receive a confirmation email with your details."
              details={[
                'Paid tickets are charged on the platform Authorize.net account. You get a confirmation email when the payment is confirmed.',
                'For refund or cancellation requests, contact the event organizer directly.',
              ]} />
          </Section>
        </div>

        {/* For Organizers */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
          <Section label="Organizers" title="Running your first event">
            <Step number="1" title="Get Your Membership"
              description="Sign up for a membership to access the platform's event management tools." />
            <Step number="2" title="Complete Your Organizer Profile"
              description="Set up your organization name, contact information, and support details. This appears on your event pages." />
            <Step number="3" title="Set Ticket Prices"
              description="Paid tickets, add-ons, tax, and discount codes are charged on the platform Authorize.net account. You do not connect your own processor."
              details={[
                'Free tickets confirm immediately and send a confirmation email.',
                'Paid tickets open a secure Authorize.net payment page.',
                'Your membership plan is billed separately from ticket sales.',
              ]} />
            <Step number="4" title="Create Your Event"
              description="Fill in event details — title, date, venue, description, and images. Set up ticket types with pricing."
              details={[
                'Create multiple ticket types (General, VIP, Early Bird, etc.).',
                'Set prices for each type, or leave at $0 for free events.',
                'Set registration open/close dates and maximum capacity.',
              ]} />
            <Step number="5" title="Configure Tax (Optional)"
              description="If your local requirements call for it, enable the tax toggle and set your rate and label."
              details={[
                "Use the 'Apply tax?' toggle in the event creation form.",
                "Enter your tax rate (e.g. 8.25%) and a label (e.g. 'Sales Tax').",
                'The tax line will appear on the attendee checkout summary.',
                'You are responsible for determining whether tax applies and for remitting it.',
              ]} />
            <Step number="6" title="Publish & Manage" last
              description="Your event goes live immediately. Monitor registrations, manage attendees, and create discount codes from your dashboard." />
          </Section>
        </div>

        {/* Payment flow */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
          <Section label="Payments" title="How money moves">
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-5">
                <h3 className="font-semibold text-blue-900 mb-1.5 text-sm">Platform fees</h3>
                <p className="text-blue-800 text-sm leading-relaxed">
                  Subscription, setup, and maintenance fees are paid to the platform for app access.
                  The platform is the merchant for these charges.
                </p>
              </div>
              <div className="rounded-xl border bg-green-50 p-5" style={{ borderColor: 'color-mix(in srgb, var(--color-primary) 30%, transparent)' }}>
                <h3 className="font-semibold text-green-900 mb-1.5 text-sm">Event registration payments</h3>
                <p className="text-green-800 text-sm leading-relaxed">
                  Attendee ticket payments, including add-ons, tax, and discounts, are charged on the
                  platform Authorize.net account. Organizers do not connect a separate processor.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-5">
              <h3 className="font-semibold text-amber-900 mb-1.5 text-sm">Platform service fee</h3>
              <p className="text-amber-800 text-sm leading-relaxed">
                Membership plans are $29, $59, $99, $149, or $199+ per month after a 14-day trial.
                An extra open-event slot is $15 per month. Those charges use the card saved at plan checkout.
              </p>
            </div>
          </Section>
        </div>

        {/* Responsibility table */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm overflow-x-auto">
          <Section label="Clarity" title="Who handles what">
            <table className="w-full text-sm min-w-[540px]">
              <thead>
                <tr className="border-b border-gray-200">
                  {['Area', 'Platform', 'Organizer', 'Processor'].map((h) => (
                    <th key={h} className="text-left py-3 pr-4 font-semibold text-gray-900 first:pl-0">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {[
                  ['App access fees',    'Collects subscription + setup fees',       'Pays platform fees',                        '—'],
                  ['Event creation',     'Provides tools & registration setup',       'Creates events & manages content',          '—'],
                  ['Event payments',     'Charges tickets on the platform account',   'Sets prices, tax, and refund policy',       'Authorize.net processes the card'],
                  ['Tax',               'Provides optional field & reminder',         'Decides if tax applies & configures',       'May process tax details'],
                  ['Refunds & disputes', 'Supports app workflow questions',           'Handles attendee/event policies',           'Handles chargebacks & settlement'],
                ].map(([area, ...cols]) => (
                  <tr key={area} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 pr-4 font-medium text-gray-800">{area}</td>
                    {cols.map((c, i) => (
                      <td key={i} className="py-3 pr-4 text-gray-500">{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>

        {/* FAQ accordion */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
          <Section label="FAQ" title="Frequently asked questions">
            <FaqAccordion />
          </Section>
        </div>

        {/* CTA */}
        <div className="text-center pb-4">
          <p className="text-gray-500 mb-5 text-sm">Ready to get started?</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/register"
              className="px-6 py-3 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
              style={{ background: 'var(--color-primary)' }}>
              Sign Up Free
            </Link>
            <Link href="/browse"
              className="px-6 py-3 rounded-xl text-sm font-semibold text-gray-700 border border-gray-300 hover:bg-gray-50 transition-colors">
              Browse Events
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
