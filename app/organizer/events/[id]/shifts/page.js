'use client'

import { useState, useEffect, use } from 'react'
import Link from 'next/link'

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function duration(start, end) {
  if (!start || !end) return null
  const m = Math.round((new Date(end) - new Date(start)) / 60000)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60), rem = m % 60
  return rem ? `${h}h ${rem}m` : `${h}h`
}

const EMPTY = { shift_name: '', shift_start: '', shift_end: '', location: '', notes: '', max_volunteers: 1 }

export default function OrganizerShiftsPage({ params }) {
  const { id: eventId } = use(params)
  const [shifts, setShifts] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function load() {
    setLoading(true)
    const res = await fetch(`/api/organizer/events/${eventId}/shifts`)
    if (res.ok) {
      const { shifts: data } = await res.json()
      setShifts(data || [])
    }
    setLoading(false)
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { Promise.resolve().then(() => load()) }, [eventId])

  async function handleAdd(e) {
    e.preventDefault()
    if (!form.shift_name.trim()) { setError('Shift name is required'); return }
    setSaving(true); setError(''); setSuccess('')
    const res = await fetch(`/api/organizer/events/${eventId}/shifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (res.ok) {
      setSuccess('Shift created successfully')
      setForm(EMPTY)
      await load()
    } else {
      const { error: msg } = await res.json().catch(() => ({}))
      setError(msg || 'Failed to create shift')
    }
    setSaving(false)
  }

  async function handleDelete(shiftId) {
    if (!confirm('Delete this shift? All claims will also be removed.')) return
    const res = await fetch(`/api/organizer/events/${eventId}/shifts?shift_id=${shiftId}`, { method: 'DELETE' })
    if (res.ok) await load()
  }

  return (
    <main id="main-content" className="max-w-4xl mx-auto px-4 py-10">
      <div className="flex items-center gap-3 mb-8">
        <Link href="/organizer/reports" className="text-sm text-gray-500 hover:text-gray-700">← Reports</Link>
        <span className="text-gray-300">/</span>
        <h1 className="text-2xl font-bold text-gray-900">Open Shift Management</h1>
      </div>

      {/* Add shift form */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-8 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Post a New Open Shift</h2>
        <form onSubmit={handleAdd} className="space-y-4">
          {error && (
            <div role="alert" aria-live="assertive" className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
              {error}
            </div>
          )}
          {success && (
            <div role="status" aria-live="polite" className="bg-green-50 border border-green-200 text-green-700 px-4 py-2 rounded-lg text-sm">
              {success}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Shift Name <span className="text-red-500">*</span></label>
              <input
                type="text"
                value={form.shift_name}
                onChange={e => setForm(f => ({ ...f, shift_name: e.target.value }))}
                placeholder="e.g. Registration Desk, Door Security"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start</label>
              <input
                type="datetime-local"
                value={form.shift_start}
                onChange={e => setForm(f => ({ ...f, shift_start: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End</label>
              <input
                type="datetime-local"
                value={form.shift_end}
                onChange={e => setForm(f => ({ ...f, shift_end: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                placeholder="e.g. Main Entrance"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Spots Available</label>
              <input
                type="number"
                min={1}
                max={100}
                value={form.max_volunteers}
                onChange={e => setForm(f => ({ ...f, max_volunteers: parseInt(e.target.value) || 1 }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder="Any details staff should know"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-600 transition-colors disabled:opacity-50"
          >
            {saving ? 'Creating…' : 'Create Shift'}
          </button>
        </form>
      </div>

      {/* Shifts list */}
      <div>
        <h2 className="text-base font-semibold text-gray-900 mb-3">Posted Shifts</h2>
        {loading ? (
          <p className="text-gray-400 text-sm">Loading shifts…</p>
        ) : shifts.length === 0 ? (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-8 text-center">
            <p className="text-gray-500 text-sm">No open shifts posted yet. Create one above to let staff sign up.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {shifts.map(shift => {
              const claimed = shift.shift_claims?.length ?? 0
              const isFull = claimed >= shift.max_volunteers
              return (
                <div key={shift.id} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-semibold text-gray-900">{shift.shift_name}</span>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                          isFull
                            ? 'bg-red-50 text-red-600 border-red-200'
                            : 'bg-green-50 text-green-700 border-green-200'
                        }`}>
                          {claimed}/{shift.max_volunteers} filled
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 space-y-0.5">
                        {(shift.shift_start || shift.shift_end) && (
                          <div>{fmtDate(shift.shift_start)} → {fmtDate(shift.shift_end)}
                            {shift.shift_start && shift.shift_end && (
                              <span className="ml-1 text-gray-400">({duration(shift.shift_start, shift.shift_end)})</span>
                            )}
                          </div>
                        )}
                        {shift.location && <div>📍 {shift.location}</div>}
                        {shift.notes && <div className="text-gray-400 italic">{shift.notes}</div>}
                      </div>

                      {shift.shift_claims?.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs font-semibold text-gray-600 mb-1">Signed up:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {shift.shift_claims.map(c => {
                              const p = c.user_profiles
                              const name = p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.email : c.user_id
                              return (
                                <span key={c.id} className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                                  {name}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => handleDelete(shift.id)}
                      className="text-xs text-red-500 hover:text-red-700 font-medium flex-shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}
