'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const RESOURCE_TYPES = [
  { value: 'document', label: 'Document', icon: '📄' },
  { value: 'video', label: 'Video', icon: '🎬' },
  { value: 'link', label: 'Link', icon: '🔗' },
  { value: 'note', label: 'Note', icon: '📝' },
  { value: 'policy', label: 'Policy', icon: '📋' },
  { value: 'schedule', label: 'Schedule', icon: '📅' },
]

const ROLE_OPTIONS = [
  { value: 'staff', label: 'Staff' },
  { value: 'volunteer', label: 'Volunteers' },
]

const emptyForm = { title: '', description: '', url: '', resource_type: 'document', visible_to: ['staff', 'volunteer'] }

export default function ResourcesPage() {
  const params = useParams()
  const router = useRouter()
  const eventId = params.id

  const [loading, setLoading] = useState(true)
  const [resources, setResources] = useState([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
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
        await loadResources()
      } catch {
        setError('Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [eventId, router])

  const loadResources = async () => {
    const res = await fetch(`/api/organizer/events/${eventId}/resources`, { credentials: 'include' })
    if (!res.ok) { setError('Could not load resources'); return }
    const data = await res.json()
    setResources(data.resources || [])
  }

  const toggleVisibility = (role) => {
    setForm(f => ({
      ...f,
      visible_to: f.visible_to.includes(role)
        ? f.visible_to.filter(r => r !== role)
        : [...f.visible_to, role]
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) { setFormError('Title is required.'); return }
    if (form.visible_to.length === 0) { setFormError('Select at least one audience.'); return }

    setSaving(true)
    setFormError('')
    try {
      const res = await fetch(`/api/organizer/events/${eventId}/resources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form)
      })
      const data = await res.json()
      if (!res.ok) { setFormError(data.error || 'Failed to save'); return }
      setForm(emptyForm)
      setShowForm(false)
      await loadResources()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (resourceId) => {
    if (!confirm('Remove this resource?')) return
    await fetch(`/api/organizer/events/${eventId}/resources?resource_id=${resourceId}`, {
      method: 'DELETE', credentials: 'include'
    })
    await loadResources()
  }

  const typeInfo = (type) => RESOURCE_TYPES.find(t => t.value === type) || RESOURCE_TYPES[0]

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
            <h1 className="text-2xl font-bold text-gray-900 mt-3">Training & Resources</h1>
            <p className="text-sm text-gray-500 mt-1">
              Share documents, links, and notes with your staff and volunteers.
            </p>
          </div>
          <button onClick={() => { setShowForm(f => !f); setFormError('') }} className="btn-primary text-sm">
            {showForm ? 'Cancel' : '+ Add resource'}
          </button>
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {showForm && (
          <div className="card p-5 mb-6">
            <h2 className="text-sm font-semibold text-gray-700 mb-4">New resource</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Title <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Volunteer Handbook, Badge Scanning Guide"
                    className="input w-full text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
                  <select
                    value={form.resource_type}
                    onChange={e => setForm(f => ({ ...f, resource_type: e.target.value }))}
                    className="input w-full text-sm"
                  >
                    {RESOURCE_TYPES.map(t => (
                      <option key={t.value} value={t.value}>{t.icon} {t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">URL <span className="text-gray-400">(optional)</span></label>
                  <input
                    type="url"
                    value={form.url}
                    onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
                    placeholder="https://..."
                    className="input w-full text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Notes / description <span className="text-gray-400">(optional)</span></label>
                  <textarea
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    rows={3}
                    placeholder="Additional context for staff..."
                    className="input w-full text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">Visible to <span className="text-red-500">*</span></label>
                <div className="flex gap-3">
                  {ROLE_OPTIONS.map(r => (
                    <label key={r.value} className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={form.visible_to.includes(r.value)}
                        onChange={() => toggleVisibility(r.value)}
                        className="rounded border-gray-300"
                      />
                      <span className="text-sm text-gray-700">{r.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <button type="submit" disabled={saving} className="btn-primary text-sm disabled:opacity-50">
                {saving ? 'Saving…' : 'Add resource'}
              </button>
            </form>
          </div>
        )}

        {resources.length === 0 ? (
          <div className="card p-10 text-center">
            <div className="text-3xl mb-3">📚</div>
            <h2 className="text-sm font-semibold text-gray-900 mb-1">No resources yet</h2>
            <p className="text-xs text-gray-500">Add handbooks, guides, links, and notes for your team.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {resources.map((r) => {
              const info = typeInfo(r.resource_type)
              return (
                <div key={r.id} className="card p-4 flex items-start gap-3">
                  <span className="text-xl flex-shrink-0 mt-0.5">{info.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {r.url ? (
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          {r.title}
                        </a>
                      ) : (
                        <span className="text-sm font-medium text-gray-900">{r.title}</span>
                      )}
                      <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">{info.label}</span>
                    </div>
                    {r.description && (
                      <p className="text-xs text-gray-500 mt-1 whitespace-pre-wrap">{r.description}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">
                      Visible to: {r.visible_to?.join(', ') || 'everyone'}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDelete(r.id)}
                    className="text-xs text-gray-400 hover:text-red-500 shrink-0"
                    title="Remove"
                  >
                    ✕
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
