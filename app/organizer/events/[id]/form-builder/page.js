'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const FIELD_TYPES = [
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone number' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Dropdown (single choice)' },
  { value: 'multiselect', label: 'Multiple choice' },
  { value: 'checkbox', label: 'Checkbox (yes/no)' },
]

const TYPE_NEEDS_OPTIONS = ['select', 'multiselect']

const emptyForm = { field_key: '', label: '', field_type: 'text', placeholder: '', required: false, options_raw: '' }

function toSlug(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50)
}

export default function FormBuilderPage() {
  const params = useParams()
  const router = useRouter()
  const eventId = params.id

  const [loading, setLoading] = useState(true)
  const [fields, setFields] = useState([])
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
        await loadFields()
      } catch {
        setError('Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [eventId, router])

  const loadFields = async () => {
    const res = await fetch(`/api/events/${eventId}/custom-fields`, { credentials: 'include' })
    if (!res.ok) { setError('Could not load form fields'); return }
    const data = await res.json()
    setFields(data.fields || [])
  }

  const handleLabelChange = (label) => {
    setForm(f => ({
      ...f,
      label,
      field_key: f.field_key || toSlug(label)
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.label.trim()) { setFormError('Label is required.'); return }
    if (!form.field_key) { setFormError('Field key is required.'); return }
    if (TYPE_NEEDS_OPTIONS.includes(form.field_type) && !form.options_raw.trim()) {
      setFormError('Enter at least one option (one per line).'); return
    }

    const options = TYPE_NEEDS_OPTIONS.includes(form.field_type)
      ? form.options_raw.split('\n').map(s => s.trim()).filter(Boolean)
      : undefined

    setSaving(true)
    setFormError('')
    try {
      const res = await fetch(`/api/events/${eventId}/custom-fields`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          field_key: form.field_key,
          label: form.label.trim(),
          field_type: form.field_type,
          placeholder: form.placeholder.trim() || null,
          required: form.required,
          options,
          sort_order: fields.length,
        })
      })
      const data = await res.json()
      if (!res.ok) { setFormError(data.error || 'Failed to save'); return }
      setForm(emptyForm)
      setShowForm(false)
      await loadFields()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (fieldId) => {
    if (!confirm('Remove this field? Existing responses will be preserved in registration data.')) return
    await fetch(`/api/events/${eventId}/custom-fields?field_id=${fieldId}`, {
      method: 'DELETE', credentials: 'include'
    })
    await loadFields()
  }

  const moveField = async (fieldId, direction) => {
    const idx = fields.findIndex(f => f.id === fieldId)
    if (idx === -1) return
    const newFields = [...fields]
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (swapIdx < 0 || swapIdx >= newFields.length) return
    ;[newFields[idx], newFields[swapIdx]] = [newFields[swapIdx], newFields[idx]]
    setFields(newFields)

    await fetch(`/api/events/${eventId}/custom-fields`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ order: newFields.map((f, i) => ({ id: f.id, sort_order: i })) })
    })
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
            <h1 className="text-2xl font-bold text-gray-900 mt-3">Registration Form Builder</h1>
            <p className="text-sm text-gray-500 mt-1">
              Add custom questions to the registration form. Attendees fill these in when they register.
            </p>
          </div>
          <button onClick={() => { setShowForm(f => !f); setFormError('') }} className="btn-primary text-sm">
            {showForm ? 'Cancel' : '+ Add field'}
          </button>
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Field creation form */}
        {showForm && (
          <div className="card p-5 mb-6">
            <h2 className="text-sm font-semibold text-gray-700 mb-4">New custom field</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Question label <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={form.label}
                    onChange={e => handleLabelChange(e.target.value)}
                    placeholder="e.g. Company size, T-shirt size"
                    className="input w-full text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Field type <span className="text-red-500">*</span></label>
                  <select
                    value={form.field_type}
                    onChange={e => setForm(f => ({ ...f, field_type: e.target.value }))}
                    className="input w-full text-sm"
                  >
                    {FIELD_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Field key (auto-generated)</label>
                  <input
                    type="text"
                    value={form.field_key}
                    onChange={e => setForm(f => ({ ...f, field_key: toSlug(e.target.value) }))}
                    placeholder="e.g. company_size"
                    className="input w-full text-sm font-mono"
                    pattern="^[a-z][a-z0-9_]{0,49}$"
                    title="Lowercase letters, numbers, underscores; starts with a letter"
                  />
                </div>
                {!TYPE_NEEDS_OPTIONS.includes(form.field_type) && form.field_type !== 'checkbox' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Placeholder text</label>
                    <input
                      type="text"
                      value={form.placeholder}
                      onChange={e => setForm(f => ({ ...f, placeholder: e.target.value }))}
                      placeholder="Optional hint for attendees"
                      className="input w-full text-sm"
                    />
                  </div>
                )}
              </div>

              {TYPE_NEEDS_OPTIONS.includes(form.field_type) && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Options <span className="text-red-500">*</span>
                    <span className="text-gray-400 font-normal ml-1">(one per line)</span>
                  </label>
                  <textarea
                    value={form.options_raw}
                    onChange={e => setForm(f => ({ ...f, options_raw: e.target.value }))}
                    rows={4}
                    placeholder={"Option 1\nOption 2\nOption 3"}
                    className="input w-full text-sm"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.required}
                  onChange={e => setForm(f => ({ ...f, required: e.target.checked }))}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">Required field</span>
              </label>

              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <button type="submit" disabled={saving} className="btn-primary text-sm disabled:opacity-50">
                {saving ? 'Saving…' : 'Add field'}
              </button>
            </form>
          </div>
        )}

        {/* Built-in fields notice */}
        <div className="card p-4 mb-5 bg-blue-50 border border-blue-200">
          <p className="text-xs text-blue-800">
            <strong>Built-in fields</strong> (always shown): Name, Email, Phone, Company, Job Title, Ticket type, Quantity, Dietary restrictions, Accessibility needs, Emergency contact, Special requirements.
            Add custom fields below to extend the form.
          </p>
        </div>

        {/* Fields list */}
        {fields.length === 0 ? (
          <div className="card p-10 text-center">
            <div className="text-3xl mb-3">📝</div>
            <h2 className="text-sm font-semibold text-gray-900 mb-1">No custom fields yet</h2>
            <p className="text-xs text-gray-500">Add a field to collect extra information from attendees.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {fields.map((f, idx) => (
              <div key={f.id} className="card p-4 flex items-center gap-3">
                <div className="flex flex-col gap-1">
                  <button
                    onClick={() => moveField(f.id, 'up')}
                    disabled={idx === 0}
                    className="text-gray-300 hover:text-gray-600 disabled:opacity-20 text-xs leading-none"
                    title="Move up"
                  >▲</button>
                  <button
                    onClick={() => moveField(f.id, 'down')}
                    disabled={idx === fields.length - 1}
                    className="text-gray-300 hover:text-gray-600 disabled:opacity-20 text-xs leading-none"
                    title="Move down"
                  >▼</button>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-gray-900">{f.label}</p>
                    {f.required && (
                      <span className="text-xs bg-red-50 text-red-600 border border-red-100 px-1.5 py-0.5 rounded">required</span>
                    )}
                    <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-mono">{f.field_type}</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">key: <span className="font-mono">{f.field_key}</span>
                    {f.placeholder ? ` · placeholder: "${f.placeholder}"` : ''}
                    {f.options ? ` · ${f.options.length} options` : ''}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(f.id)}
                  className="text-xs text-gray-400 hover:text-red-500 shrink-0"
                  title="Remove field"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        {fields.length > 0 && (
          <p className="text-xs text-gray-400 mt-4 text-center">
            Custom fields appear at the bottom of the registration form, after all built-in fields.
          </p>
        )}
      </div>
    </div>
  )
}
