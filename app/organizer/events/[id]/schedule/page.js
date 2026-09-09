'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const SESSION_TYPES = ['talk', 'workshop', 'panel', 'keynote', 'break', 'other']
const TYPE_COLORS = {
  talk: 'bg-blue-100 text-blue-700',
  workshop: 'bg-purple-100 text-purple-700',
  panel: 'bg-teal-100 text-teal-700',
  keynote: 'bg-yellow-100 text-yellow-700',
  break: 'bg-gray-100 text-gray-500',
  other: 'bg-gray-100 text-gray-600',
}

const fmtTime = (iso) => iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'
const duration = (s, e) => {
  if (!s || !e) return ''
  const mins = Math.round((new Date(e) - new Date(s)) / 60000)
  return mins < 60 ? `${mins}m` : `${Math.floor(mins/60)}h${mins%60 ? ` ${mins%60}m` : ''}`
}

const speakerName = (sp) => [sp.profile?.first_name, sp.profile?.last_name].filter(Boolean).join(' ') || sp.profile?.email || sp.user_id

export default function EventSchedulePage() {
  const params = useParams()
  const router = useRouter()
  const eventId = params.id

  const [loading, setLoading] = useState(true)
  const [sessions, setSessions] = useState([])
  const [speakers, setSpeakers] = useState([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', session_type: 'talk', starts_at: '', ends_at: '', location: '', capacity: '', speaker_ids: [] })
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
        await Promise.all([loadSessions(), loadSpeakers()])
      } catch {
        setError('Failed to load schedule')
      } finally {
        setLoading(false)
      }
    })()
  }, [eventId, router])

  const loadSessions = async () => {
    const res = await fetch(`/api/events/${eventId}/sessions`, { credentials: 'include' })
    if (!res.ok) { setError('Could not load sessions'); return }
    const data = await res.json()
    setSessions(data.sessions || [])
  }

  const loadSpeakers = async () => {
    const res = await fetch(`/api/events/${eventId}/speakers`, { credentials: 'include' })
    if (res.ok) {
      const data = await res.json()
      setSpeakers(data.speakers || [])
    }
  }

  const toggleSpeaker = (userId) => {
    setForm(f => ({
      ...f,
      speaker_ids: f.speaker_ids.includes(userId)
        ? f.speaker_ids.filter(id => id !== userId)
        : [...f.speaker_ids, userId]
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) { setFormError('Title is required.'); return }
    if (!form.starts_at) { setFormError('Start time is required.'); return }
    if (!form.ends_at) { setFormError('End time is required.'); return }
    if (new Date(form.ends_at) <= new Date(form.starts_at)) { setFormError('End time must be after start time.'); return }

    setSaving(true)
    setFormError('')
    try {
      const res = await fetch(`/api/events/${eventId}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim() || null,
          session_type: form.session_type,
          starts_at: form.starts_at,
          ends_at: form.ends_at,
          location: form.location.trim() || null,
          capacity: form.capacity ? parseInt(form.capacity) : null,
          speaker_ids: form.speaker_ids,
        })
      })
      const data = await res.json()
      if (!res.ok) { setFormError(data.error || 'Failed to save'); return }
      setForm({ title: '', description: '', session_type: 'talk', starts_at: '', ends_at: '', location: '', capacity: '', speaker_ids: [] })
      setShowForm(false)
      await loadSessions()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (sessionId) => {
    if (!confirm('Delete this session?')) return
    await fetch(`/api/events/${eventId}/sessions?session_id=${sessionId}`, {
      method: 'DELETE', credentials: 'include'
    })
    await loadSessions()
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
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <Link href="/organizer/reports" className="text-sm text-primary hover:text-primary-600">
              ← Reports
            </Link>
            <h1 className="text-2xl font-bold text-gray-900 mt-3">Event Schedule</h1>
            <p className="text-sm text-gray-500 mt-1">Build the agenda. Attendees see this on the event page.</p>
          </div>
          <button onClick={() => { setShowForm(f => !f); setFormError('') }} className="btn-primary text-sm">
            {showForm ? 'Cancel' : '+ Add session'}
          </button>
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {showForm && (
          <div className="card p-5 mb-6">
            <h2 className="text-sm font-semibold text-gray-700 mb-4">New session</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Title <span className="text-red-500">*</span></label>
                  <input type="text" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Opening Keynote" maxLength={300} className="input w-full text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
                  <select value={form.session_type} onChange={e => setForm(f => ({ ...f, session_type: e.target.value }))} className="input w-full text-sm">
                    {SESSION_TYPES.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Location</label>
                  <input type="text" value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                    placeholder="Main stage, Room A…" className="input w-full text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Starts <span className="text-red-500">*</span></label>
                  <input type="datetime-local" value={form.starts_at} onChange={e => setForm(f => ({ ...f, starts_at: e.target.value }))} className="input w-full text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Ends <span className="text-red-500">*</span></label>
                  <input type="datetime-local" value={form.ends_at} onChange={e => setForm(f => ({ ...f, ends_at: e.target.value }))} className="input w-full text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Capacity (optional)</label>
                  <input type="number" value={form.capacity} onChange={e => setForm(f => ({ ...f, capacity: e.target.value }))}
                    min="1" placeholder="Unlimited" className="input w-full text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
                  <input type="text" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    placeholder="Brief summary" className="input w-full text-sm" />
                </div>
              </div>

              {speakers.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-2">Assign speakers</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {speakers.map(sp => (
                      <label key={sp.user_id} className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer text-sm transition-colors ${
                        form.speaker_ids.includes(sp.user_id)
                          ? 'border-primary bg-primary/5 text-gray-900'
                          : 'border-gray-200 text-gray-600 hover:border-gray-300'
                      }`}>
                        <input
                          type="checkbox"
                          className="accent-primary"
                          checked={form.speaker_ids.includes(sp.user_id)}
                          onChange={() => toggleSpeaker(sp.user_id)}
                        />
                        <span className="font-medium">{speakerName(sp)}</span>
                        {sp.presentation_title && <span className="text-xs text-gray-400 truncate">· {sp.presentation_title}</span>}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <button type="submit" disabled={saving} className="btn-primary text-sm disabled:opacity-50">
                {saving ? 'Saving…' : 'Save session'}
              </button>
            </form>
          </div>
        )}

        {sessions.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="text-4xl mb-4">🗓️</div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No sessions yet</h2>
            <p className="text-gray-500 text-sm">Add sessions to build the event agenda.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sessions.map(s => {
              const assignedSpeakers = (s.speaker_ids || [])
                .map(uid => speakers.find(sp => sp.user_id === uid))
                .filter(Boolean)
              return (
              <div key={s.id} className="card p-4 flex items-start gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${TYPE_COLORS[s.session_type] || TYPE_COLORS.other}`}>
                      {s.session_type}
                    </span>
                    {s.location && <span className="text-xs text-gray-500">📍 {s.location}</span>}
                    {s.capacity && <span className="text-xs text-gray-400">Cap: {s.capacity}</span>}
                  </div>
                  <p className="font-semibold text-gray-900 text-sm">{s.title}</p>
                  {s.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{s.description}</p>}
                  {assignedSpeakers.length > 0 && (
                    <p className="text-xs text-primary mt-1">
                      🎤 {assignedSpeakers.map(speakerName).join(', ')}
                    </p>
                  )}
                  <p className="text-xs text-gray-400 mt-1.5">
                    {fmtTime(s.starts_at)} → {fmtTime(s.ends_at)}
                    {duration(s.starts_at, s.ends_at) && <span className="ml-2 text-gray-300">({duration(s.starts_at, s.ends_at)})</span>}
                  </p>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <Link
                    href={`/organizer/events/${eventId}/sessions/${s.id}/attendance`}
                    className="text-xs text-primary hover:text-primary-600 font-medium"
                  >
                    Attendance
                  </Link>
                  <button
                    onClick={() => handleDelete(s.id)}
                    className="text-xs text-gray-400 hover:text-red-500"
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
    </div>
  )
}
