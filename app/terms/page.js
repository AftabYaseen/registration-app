import Link from 'next/link'

export const metadata = {
  title: 'Terms & Conditions | At The Roc',
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Link href="/" className="text-sm text-primary hover:underline mb-2 inline-block">← Back to Home</Link>
          <h1 className="text-3xl font-bold text-gray-900">Terms &amp; Conditions</h1>
          <p className="text-sm text-gray-500 mt-1">Last updated: June 2026</p>
        </div>
      </header>

      <main id="main-content" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="prose prose-gray max-w-none space-y-8">

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">1. Overview</h2>
            <p className="text-gray-700 leading-relaxed">
              At The Roc (&quot;the Platform&quot;) is a software-as-a-service application that provides event registration,
              management, and membership tools. By using this Platform, you agree to the following terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">2. Platform Services</h2>
            <p className="text-gray-700 leading-relaxed">
              The Platform sells app access and related setup/maintenance services. The Platform provides tools for
              organizers to create events, manage registrations, and configure ticket pricing. Attendee ticket
              payments and organizer membership fees are processed on the Platform&apos;s Authorize.net account.
              The Platform does not organize events, provide event services, or guarantee event quality.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">3. Merchant of Record Disclaimer</h2>
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
              <p className="text-amber-900 font-medium">
                Ticket payments and membership fees are charged on the Platform&apos;s Authorize.net account.
              </p>
            </div>
            <p className="text-gray-700 leading-relaxed mb-3">
              Organizers do not connect a personal payment processor for checkout. When an attendee pays for a registration:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700">
              <li>The charge is created on the Platform&apos;s shared Authorize.net account.</li>
              <li>The amount includes the organizer&apos;s ticket price, selected add-ons, discounts, and any tax the organizer configured.</li>
              <li>A registration is confirmed, and the confirmation email is sent, only after Authorize.net reports the transaction as approved.</li>
              <li>The organizer remains responsible for the event, attendee support, and whether a refund should be issued.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">4. Two Payment Paths</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h3 className="font-semibold text-blue-900 mb-2">Path A: Platform Fees</h3>
                <p className="text-blue-800 text-sm">
                  Subscription fees and setup/maintenance fees are collected by the Platform for app access
                  and services. The Platform is the merchant for these charges.
                </p>
              </div>
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h3 className="font-semibold text-green-900 mb-2">Path B: Event Payments</h3>
                <p className="text-green-800 text-sm">
                  Registration payments are one-time card charges on the same platform Authorize.net account.
                  They are recorded separately from membership renewals.
                </p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">5. Taxes</h2>
            <p className="text-gray-700 leading-relaxed mb-3">
              The Platform provides an optional tax field and toggle that organizers may use when configuring
              event pricing. However:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700">
              <li>The organizer is solely responsible for determining whether tax applies to their events.</li>
              <li>The organizer is responsible for configuring the correct tax rate and label.</li>
              <li>The organizer is responsible for collecting and remitting any applicable taxes to the appropriate tax authority.</li>
              <li>The Platform does not provide tax advice, calculate tax obligations, or file tax returns on behalf of organizers.</li>
              <li>Organizers should consult with a qualified tax professional regarding their specific obligations.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">6. Organizer Responsibilities</h2>
            <p className="text-gray-700 leading-relaxed mb-3">As an event organizer on the Platform, you acknowledge that:</p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700">
              <li>You are the organizer of the events you create and you set the ticket price, add-ons, discounts, and tax.</li>
              <li>You do not need to connect a payment processor before publishing a paid event.</li>
              <li>Registration charges are processed on the Platform&apos;s Authorize.net account.</li>
              <li>You are responsible for handling attendee refunds, disputes, and customer service related to your events.</li>
              <li>You must comply with all applicable local, state, and federal laws regarding event operation, taxation, and commerce.</li>
              <li>You should only use the &quot;Apply tax&quot; feature if your local requirements call for it.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">7. Attendee Responsibilities</h2>
            <p className="text-gray-700 leading-relaxed mb-3">As an event attendee:</p>
            <ul className="list-disc pl-6 space-y-2 text-gray-700">
              <li>Your payment is charged on the Platform&apos;s Authorize.net account.</li>
              <li>Refund and cancellation policies are set by the individual event organizer.</li>
              <li>For payment disputes or refund requests, contact the event organizer directly.</li>
              <li>The Platform can assist with technical issues related to the registration process.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">8. Refunds &amp; Disputes</h2>
            <div className="bg-gray-100 rounded-lg p-4">
              <div className="grid gap-3 text-sm">
                <div className="flex gap-3">
                  <span className="font-semibold text-gray-700 w-32 flex-shrink-0">Platform support:</span>
                  <span className="text-gray-600">Helps with app setup, technical issues, and registration workflow questions.</span>
                </div>
                <div className="flex gap-3">
                  <span className="font-semibold text-gray-700 w-32 flex-shrink-0">Organizer support:</span>
                  <span className="text-gray-600">Handles attendee payment questions, refunds, and event-specific policies.</span>
                </div>
                <div className="flex gap-3">
                  <span className="font-semibold text-gray-700 w-32 flex-shrink-0">Payment processor:</span>
                  <span className="text-gray-600">Handles processor-side disputes, chargebacks, and fund settlement.</span>
                </div>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">9. Memberships &amp; Subscriptions</h2>
            <p className="text-gray-700 leading-relaxed">
              App access is provided through a membership subscription. The subscription grants access to the
              Platform&apos;s tools and features for the subscription period. Setup and maintenance fees may apply.
              Subscription terms and pricing are as displayed at the time of purchase.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">10. Account Termination</h2>
            <p className="text-gray-700 leading-relaxed">
              The Platform reserves the right to suspend or terminate accounts that violate these terms,
              engage in fraudulent activity, or misuse the Platform. Published events may be removed by
              platform administrators if they violate these terms or applicable laws.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">11. Limitation of Liability</h2>
            <p className="text-gray-700 leading-relaxed">
              The Platform provides tools and infrastructure for event management. The Platform is not liable
              for the actions of event organizers, the quality of events, payment disputes between organizers
              and attendees, or tax obligations of organizers. Use of the Platform is at your own risk.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 mb-3">12. Disclaimer</h2>
            <div className="bg-gray-100 border border-gray-300 rounded-lg p-4">
              <p className="text-gray-700 text-sm italic">
                This document is intended as operational workflow guidance and terms of use for the Platform.
                It is not legal or tax advice. Users should consult with qualified professionals for legal
                and tax guidance specific to their situation.
              </p>
            </div>
          </section>

          <section className="pt-4 border-t border-gray-200">
            <p className="text-sm text-gray-500">
              Questions about these terms? <Link href="/contact" className="text-primary hover:underline">Contact us</Link>.
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
