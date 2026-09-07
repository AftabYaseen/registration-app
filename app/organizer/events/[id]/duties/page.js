'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const fmt = (iso) => iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'

export default function StaffDutiesPage() {
  const params = useParams()
  const router = useRouter()
  const eventId = params.id

  const [loading, setLoading] = useState(true)
  const [duties, setDuties] = useState([])
  const [staffUsers, setStaffUsers] = useState([])
  const [error, setError] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ user_id: '', duty_name: '', shift_start: '', shift_end: '', location: '', notes: '' })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const user = await getCurrentUser()
        if (!user) { router.push('/login'); return }
        const profile = await getUserProfile(user.id)
        if (!profile || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
          router.push('/unauthorized')
          return
        }
        await loadDuties()
      } catch {
        setError('Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [eventId, router])

  const loadDuties = async () => {
    const res = await fetch(`/api/organizer/events/${eventId}/duties`, { credentials: 'include' })
    if (!res.ok) { setError('Could not load duties'); return }
    const data = await res.json()
    setDuties(data.duties || [])
    setStaffUsers(data.staff_users || [])
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.user_id) { setFormError('Select a staff member.'); return }
    if (!form.duty_name.trim()) { setFormError('Duty name is required.'); return }

    setSaving(true)
    setFormError('')
    try {
      const res = await fetch(`/api/organizer/events/${eventId}/duties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          user_id: form.user_id,
          duty_name: form.duty_name.trim(),
          shift_start: form.shift_start || null,
          shift_end: form.shift_end || null,
          location: form.location.trim() || null,
          notes: form.notes.trim() || null,
        })
      })
      const data = await res.json()
      if (!res.ok) { setFormError(data.error || 'Failed to save'); return }
      setForm({ user_id: '', duty_name: '', shift_start: '', shift_end: '', location: '', notes: '' })
      setShowForm(false)
      await loadDuties()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (dutyId) => {
    if (!confirm('Remove this duty assignment?')) return
    await fetch(`/api/organizer/events/${eventId}/duties?duty_id=${dutyId}`, {
      method: 'DELETE',
      credentials: 'include'
    })
    await loadDuties()
  }

  const grouped = duties.reduce((acc, d) => {
    const key = d.staff ? `${d.staff.first_name} ${d.staff.last_name}` : d.user_id
    if (!acc[key]) acc[key] = { staff: d.staff, duties: [] }
    acc[key].duties.push(d)
    return acc
  }, {})

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <Link href="/organizer/reports" className="text-sm text-primary hover:text-primary-600">
              ← Back to reports
            </Link>
            <h1 className="text-2xl font-bold text-gray-900 mt-3">Staff Duties</h1>
            <p className="text-sm text-gray-500 mt-1">Assign roles and shifts to staff members for this event.</p>
          </div>
          <button
            onClick={() => { setShowForm(f => !f); setFormError('') }}
            className="btn-primary text-sm"
          >
            {showForm ? 'Cancel' : '+ Assign duty'}
          </button>
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Assignment form */}
        {showForm && (
          <div className="card p-5 mb-6">
            <h2 className="text-sm font-semibold text-gray-700 mb-4">New duty assignment</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Staff member <span className="text-red-500">*</span></label>
                  <select
                    value={form.user_id}
                    onChange={e => setForm(f => ({ ...f, user_id: e.target.value }))}
                    className="input w-full text-sm"
                    required
                  >
                    <option value="">Select staff…</option>
                    {staffUsers.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.first_name} {u.last_name} ({u.role})
                      </option>
                    ))}
                  </select>
                  {staffUsers.length === 0 && (
                    <p className="text-xs text-gray-400 mt-1">No staff/volunteer users found in the system.</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Duty / role <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={form.duty_name}
                    onChange={e => setForm(f => ({ ...f, duty_name: e.target.value }))}
                    placeholder="e.g. Registration Desk, AV Support"
                    maxLength={200}
                    className="input w-full text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Shift start</label>
                  <input
                    type="datetime-local"
                    value={form.shift_start}
                    onChange={e => setForm(f => ({ ...f, shift_start: e.target.value }))}
                    className="input w-full text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Shift end</label>
                  <input
                    type="datetime-local"
                    value={form.shift_end}
                    onChange={e => setForm(f => ({ ...f, shift_end: e.target.value }))}
                    className="input w-full text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Location</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. Main entrance, Hall B"
                    className="input w-full text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    placeholder="Optional instructions"
                    className="input w-full text-sm"
                  />
                </div>
              </div>
              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <button type="submit" disabled={saving} className="btn-primary text-sm disabled:opacity-50">
                {saving ? 'Saving…' : 'Save assignment'}
              </button>
            </form>
          </div>
        )}

        {/* Duties list grouped by staff member */}
        {Object.keys(grouped).length === 0 ? (
          <div className="card p-12 text-center">
            <div className="text-4xl mb-4">📋</div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No duties assigned yet</h2>
            <p className="text-gray-500 text-sm mb-4">Assign duties to staff members using the button above.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {Object.entries(grouped).map(([name, { staff, duties: memberDuties }]) => (
              <div key={name} className="card overflow-hidden">
                <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                    {(staff?.first_name?.[0] || '?').toUpperCase()}{(staff?.last_name?.[0] || '').toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{name}</p>
                    {staff?.email && <p className="text-xs text-gray-500">{staff.email} · {staff.role}</p>}
                  </div>
                  <span className="ml-auto text-xs text-gray-400">{memberDuties.length} {memberDuties.length === 1 ? 'duty' : 'duties'}</span>
                </div>
                <div className="divide-y divide-gray-100">
                  {memberDuties.map(d => (
                    <div key={d.id} className="px-5 py-3 flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900">{d.duty_name}</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
                          {(d.shift_start || d.shift_end) && (
                            <p className="text-xs text-gray-500">{fmt(d.shift_start)} → {fmt(d.shift_end)}</p>
                          )}
                          {d.location && <p className="text-xs text-gray-500">📍 {d.location}</p>}
                          {d.notes && <p className="text-xs text-gray-400 italic">{d.notes}</p>}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDelete(d.id)}
                        className="text-xs text-gray-400 hover:text-red-500 shrink-0 mt-0.5"
                        title="Remove"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
