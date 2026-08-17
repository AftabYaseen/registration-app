'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function EventDiscountCodesPage() {
  const params = useParams()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [codes, setCodes] = useState([])
  const [event, setEvent] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [draft, setDraft] = useState(emptyDraft())

  useEffect(() => {
    (async () => {
      try {
        const user = await getCurrentUser()
        if (!user) {
          router.push('/login')
          return
        }
        const profile = await getUserProfile(user.id)
        if (!profile || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
          router.push('/unauthorized')
          return
        }
        await Promise.all([loadEvent(), loadCodes()])
      } catch (err) {
        console.error(err)
        setError('Could not load discount codes.')
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, params.id])

  const loadEvent = async () => {
    const res = await fetch(`/api/events/${params.id}`, { credentials: 'include' })
    if (res.ok) {
      const body = await res.json()
      setEvent(body.event)
    }
  }

  const loadCodes = async () => {
    const res = await fetch(`/api/events/${params.id}/discounts`, { credentials: 'include' })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(body.error || 'Could not load codes')
      return
    }
    const body = await res.json()
    setCodes(body.discount_codes || [])
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      // Datetime-local inputs send values WITHOUT a timezone (e.g.
       // '2026-06-18T10:00'). Postgres interprets these as UTC by default
       // which makes the code show up as 'not yet active' for users in
       // non-UTC zones. Convert to an explicit ISO string in the user's
       // local zone before sending.
      const payload = {
        ...draft,
        valid_from: draft.valid_from ? new Date(draft.valid_from).toISOString() : null,
        valid_until: draft.valid_until ? new Date(draft.valid_until).toISOString() : null
      }

      const res = await fetch(`/api/events/${params.id}/discounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      })
      const body = await res.json()
      if (!res.ok) {
        setError(body.error || 'Could not create code')
        return
      }
      setCodes((prev) => [body.discount_code, ...prev])
      setDraft(emptyDraft())
      setShowForm(false)
    } catch (err) {
      setError('Network error')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (codeRow) => {
    const res = await fetch(`/api/discount-codes/${codeRow.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ is_active: !codeRow.is_active })
    })
    if (res.ok) {
      const body = await res.json()
      setCodes(prev => prev.map(c => c.id === codeRow.id ? body.discount_code : c))
    }
  }

  const handleDelete = async (codeRow) => {
    if (!confirm(`Delete the code "${codeRow.code}"?`)) return
    const res = await fetch(`/api/discount-codes/${codeRow.id}`, {
      method: 'DELETE',
      credentials: 'include'
    })
    if (res.ok) {
      setCodes(prev => prev.filter(c => c.id !== codeRow.id))
    } else {
      const body = await res.json().catch(() => ({}))
      alert(body.error || 'Delete failed')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Discount Codes</h1>
            {event && (
              <p className="text-gray-600 text-sm">For: {event.title}</p>
            )}
          </div>
          <Link href={`/events/${params.id}/edit`} className="text-sm text-primary hover:text-primary-600">
            ← Edit event
          </Link>
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        <div className="card p-6 mb-6">
          {showForm ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">New code</h2>
                <button
                  type="button"
                  onClick={() => { setShowForm(false); setDraft(emptyDraft()); setError('') }}
                  className="text-sm text-gray-500 hover:text-gray-700"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Code *" required>
                  <input
                    type="text"
                    value={draft.code}
                    onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
                    required
                    className="input font-mono"
                    placeholder="EARLYBIRD"
                  />
                </Field>
                <Field label="Description">
                  <input
                    type="text"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    className="input"
                    placeholder="Early-bird 20% off"
                  />
                </Field>
                <Field label="Type *">
                  <select
                    value={draft.discount_type}
                    onChange={(e) => setDraft({ ...draft, discount_type: e.target.value })}
                    className="input"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed_amount">Fixed amount ($)</option>
                  </select>
                </Field>
                <Field label="Value *">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.discount_value}
                    onChange={(e) => setDraft({ ...draft, discount_value: e.target.value })}
                    required
                    className="input"
                  />
                </Field>
                <Field label="Min order">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.min_order_amount}
                    onChange={(e) => setDraft({ ...draft, min_order_amount: e.target.value })}
                    className="input"
                  />
                </Field>
                <Field label="Max discount">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.max_discount_amount}
                    onChange={(e) => setDraft({ ...draft, max_discount_amount: e.target.value })}
                    className="input"
                  />
                </Field>
                <Field label="Max uses">
                  <input
                    type="number"
                    min="1"
                    value={draft.max_uses}
                    onChange={(e) => setDraft({ ...draft, max_uses: e.target.value })}
                    className="input"
                    placeholder="Unlimited"
                  />
                </Field>
                <Field label="Active?">
                  <select
                    value={draft.is_active ? 'true' : 'false'}
                    onChange={(e) => setDraft({ ...draft, is_active: e.target.value === 'true' })}
                    className="input"
                  >
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </select>
                </Field>
                <Field label="Valid from">
                  <input
                    type="datetime-local"
                    value={draft.valid_from}
                    onChange={(e) => setDraft({ ...draft, valid_from: e.target.value })}
                    className="input"
                  />
                </Field>
                <Field label="Valid until">
                  <input
                    type="datetime-local"
                    value={draft.valid_until}
                    onChange={(e) => setDraft({ ...draft, valid_until: e.target.value })}
                    className="input"
                  />
                </Field>
              </div>

              <button
                type="submit"
                disabled={saving || !draft.code.trim() || !draft.discount_value}
                className="btn-primary"
              >
                {saving ? 'Saving…' : 'Create code'}
              </button>
            </form>
          ) : (
            <button onClick={() => setShowForm(true)} className="btn-primary">
              + New discount code
            </button>
          )}
        </div>

        {codes.length === 0 ? (
          <div className="card p-12 text-center text-gray-500 text-sm">
            No discount codes yet for this event.
          </div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-3 px-4 font-medium">Code</th>
                  <th className="py-3 px-4 font-medium">Discount</th>
                  <th className="py-3 px-4 font-medium text-right">Used</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100">
                    <td className="py-3 px-4">
                      <div className="font-mono font-medium text-gray-900">{c.code}</div>
                      {c.description && <div className="text-xs text-gray-500">{c.description}</div>}
                    </td>
                    <td className="py-3 px-4">
                      {c.discount_type === 'percentage'
                        ? `${Number(c.discount_value)}%`
                        : `$${Number(c.discount_value).toFixed(2)}`}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {c.current_uses || 0}{c.max_uses != null ? ` / ${c.max_uses}` : ''}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        c.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {c.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => toggleActive(c)}
                        className="text-xs text-primary hover:text-primary-600 mr-3"
                      >
                        {c.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        onClick={() => handleDelete(c)}
                        className="text-xs text-red-600 hover:text-red-800"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function emptyDraft() {
  return {
    code: '',
    description: '',
    discount_type: 'percentage',
    discount_value: '',
    min_order_amount: '',
    max_discount_amount: '',
    max_uses: '',
    valid_from: '',
    valid_until: '',
    is_active: true
  }
}

function Field({ label, required = false, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">
        {label}{required && ''}
      </label>
      {children}
    </div>
  )
}
