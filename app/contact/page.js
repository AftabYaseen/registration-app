'use client'

import { useState } from 'react'
import Link from 'next/link'

export default function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null) // { ok, message } | null
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSending(true)
    setError('')
    setResult(null)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      })
      const body = await res.json()
      if (!res.ok) {
        setError(body.error || 'Could not send your message')
        return
      }
      setResult({
        ok: true,
        message: body.sent
          ? 'Thanks — your message has been sent. We’ll be in touch soon.'
          : 'Thanks — your message was received (email delivery is not yet configured, but the server saw it).'
      })
      setForm({ name: '', email: '', subject: '', message: '' })
    } catch (err) {
      setError('Network error — please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-secondary-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <Link href="/" className="text-xl font-bold text-primary">← Back home</Link>
          <Link href="/login" className="text-sm font-medium text-gray-700 hover:text-primary">Sign in</Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold text-gray-900 mb-3">Get in touch</h1>
          <p className="text-gray-600">
            Questions about the platform, a demo, or anything else — drop us a line and we&apos;ll reply within one business day.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-xl border border-gray-200 p-5 text-center">
            <div className="text-2xl mb-2">✉️</div>
            <p className="text-sm font-medium text-gray-900">Email</p>
            <a href="mailto:support@eventreg.com" className="text-sm text-primary hover:text-primary-600">
              support@eventreg.com
            </a>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-5 text-center">
            <div className="text-2xl mb-2">⏰</div>
            <p className="text-sm font-medium text-gray-900">Response time</p>
            <p className="text-sm text-gray-600">Within 1 business day</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-5 text-center">
            <div className="text-2xl mb-2">📅</div>
            <p className="text-sm font-medium text-gray-900">Book a demo</p>
            <p className="text-sm text-gray-600">Mention &quot;demo&quot; in subject</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Your name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  required
                  className="input"
                  placeholder="Jane Doe"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  className="input"
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Subject</label>
              <input
                type="text"
                name="subject"
                value={form.subject}
                onChange={handleChange}
                className="input"
                placeholder="What's this about?"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Message <span className="text-red-500">*</span>
              </label>
              <textarea
                name="message"
                value={form.message}
                onChange={handleChange}
                required
                rows={6}
                className="input"
                placeholder="Tell us how we can help…"
              />
            </div>

            {error && (
              <div className="rounded-md border-l-4 border-red-400 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}
            {result?.ok && (
              <div className="rounded-md border-l-4 border-green-400 bg-green-50 px-4 py-3 text-sm text-green-800">
                {result.message}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-gray-500">
                We’ll never share your email.
              </p>
              <button
                type="submit"
                disabled={sending}
                className="btn-primary"
              >
                {sending ? 'Sending…' : 'Send message'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
