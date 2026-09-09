'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { getCurrentUser } from '@/lib/auth'
import SiteNav from '@/components/ui/SiteNav'
import SiteFooter from '@/components/ui/SiteFooter'

export default function ContactPage() {
  const [user, setUser] = useState(null)
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getCurrentUser().then(setUser).catch(() => {})
  }, [])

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
        body: JSON.stringify(form),
      })
      const body = await res.json()
      if (!res.ok) { setError(body.error || 'Could not send your message'); return }
      setResult({ ok: true, message: body.sent
        ? "Thanks — your message has been sent. We'll be in touch soon."
        : "Thanks — your message was received." })
      setForm({ name: '', email: '', subject: '', message: '' })
    } catch {
      setError('Network error — please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <SiteNav user={user} />

      {/* Page header */}
      <div className="bg-gray-950 text-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--color-primary)' }}>
            Contact us
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold mb-4 tracking-tight">Get in touch</h1>
          <p className="text-gray-300 text-lg max-w-xl mx-auto leading-relaxed">
            Questions, demo requests, or anything else — drop us a line and we&apos;ll reply within one business day.
          </p>
        </div>
      </div>

      <main id="main-content" className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12">

        {/* Contact info cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
          {[
            {
              icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              ),
              title: 'Email',
              body: <a href="mailto:hello@attheroc.com" className="text-sm font-medium hover:underline" style={{ color: 'var(--color-primary)' }}>hello@attheroc.com</a>,
            },
            {
              icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
              title: 'Response time',
              body: <p className="text-sm text-gray-500">Within 1 business day</p>,
            },
            {
              icon: (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              ),
              title: 'Book a demo',
              body: <p className="text-sm text-gray-500">Mention &ldquo;demo&rdquo; in your subject</p>,
            },
          ].map(({ icon, title, body }) => (
            <div key={title} className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col items-center text-center gap-3">
              <div className="w-11 h-11 rounded-lg flex items-center justify-center text-gray-600"
                style={{ background: 'color-mix(in srgb, var(--color-primary) 10%, white)' }}>
                {icon}
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900 mb-1">{title}</p>
                {body}
              </div>
            </div>
          ))}
        </div>

        {/* Form */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-6">Send a message</h2>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Your name <span className="text-red-500">*</span>
                </label>
                <input type="text" name="name" value={form.name} onChange={handleChange} required className="input" placeholder="Jane Doe" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Email address <span className="text-red-500">*</span>
                </label>
                <input type="email" name="email" value={form.email} onChange={handleChange} required className="input" placeholder="you@example.com" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Subject</label>
              <input type="text" name="subject" value={form.subject} onChange={handleChange} className="input" placeholder="What&rsquo;s this about?" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Message <span className="text-red-500">*</span>
              </label>
              <textarea name="message" value={form.message} onChange={handleChange} required rows={6} className="input resize-none" placeholder="Tell us how we can help…" />
            </div>

            {error && (
              <div className="rounded-lg border-l-4 border-red-400 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
            )}
            {result?.ok && (
              <div className="rounded-lg border-l-4 bg-green-50 px-4 py-3 text-sm text-green-800" style={{ borderColor: 'var(--color-primary)' }}>
                {result.message}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-gray-400">We&apos;ll never share your email.</p>
              <button
                type="submit"
                disabled={sending}
                className="px-6 py-2.5 text-sm font-semibold text-white rounded-lg transition-all hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'var(--color-primary)' }}
              >
                {sending ? 'Sending…' : 'Send message →'}
              </button>
            </div>
          </form>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
