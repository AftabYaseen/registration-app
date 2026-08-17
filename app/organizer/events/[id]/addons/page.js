'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function EventAddonsPage() {
  const params = useParams()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [addons, setAddons] = useState([])
  const [eventTitle, setEventTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [form, setForm] = useState({ name: '', description: '', price: '', quantity_available: '' })

  useEffect(() => {
    (async () => {
      try {
        const user = await getCurrentUser()
        if (!user) { router.push('/login'); return }
        const profile = await getUserProfile(user.id)
        if (!profile || !['organizer', 'admin', 'super_admin'].includes(profile.role)) {
          router.push('/unauthorized'); return
        }

        const [eventRes, addonsRes] = await Promise.all([
          fetch(`/api/events/${params.id}`, { credentials: 'include' }),
          fetch(`/api/events/${params.id}/addons`)
        ])

        if (eventRes.ok) {
          const d = await eventRes.json()
          setEventTitle(d.event?.title || 'Event')
        }
        if (addonsRes.ok) {
          const d = await addonsRes.json()
          setAddons(d.addons || [])
        }
      } catch (err) {
        setError('Failed to load data')
      } finally {
        setLoading(false)
      }
    })()
  }, [params.id, router])

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) { setError('Name is required'); return }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const res = await fetch(`/api/events/${params.id}/addons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim() || null,
          price: parseFloat(form.price) || 0,
          quantity_available: form.quantity_available ? parseInt(form.quantity_available) : null
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setAddons(prev => [...prev, data.addon])
      setForm({ name: '', description: '', price: '', quantity_available: '' })
      setSuccess('Add-on created!')
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(err.message || 'Failed to create add-on')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (addonId) => {
    if (!window.confirm('Delete this add-on?')) return
    try {
      const res = await fetch(`/api/events/${params.id}/addons?addon_id=${addonId}`, {
        method: 'DELETE',
        credentials: 'include'
      })
      if (!res.ok) throw new Error('Delete failed')
      setAddons(prev => prev.filter(a => a.id !== addonId))
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <LoadingSpinner size="lg" />
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link href="/organizer/events" className="text-sm text-primary hover:text-primary-600">
            ← Back to Events
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-2">Manage Add-ons</h1>
          {eventTitle && <p className="text-gray-500 text-sm mt-0.5">{eventTitle}</p>}
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
        )}
        {success && (
          <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">{success}</div>
        )}

        {/* Current add-ons */}
        {addons.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm mb-6 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-900">Current Add-ons</h2>
            </div>
            <div className="divide-y divide-gray-100">
              {addons.map(addon => (
                <div key={addon.id} className="px-6 py-4 flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900">{addon.name}</p>
                    {addon.description && <p className="text-sm text-gray-500">{addon.description}</p>}
                    <div className="flex gap-3 mt-1 text-xs text-gray-400">
                      <span>{addon.price === 0 ? 'Free' : `$${Number(addon.price).toFixed(2)}`}</span>
                      {addon.quantity_available !== null && (
                        <span>{addon.quantity_available - (addon.quantity_sold || 0)} remaining</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(addon.id)}
                    className="text-sm text-red-500 hover:text-red-700 transition-colors flex-shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Add new add-on */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Add New Add-on</h2>
          <p className="text-sm text-gray-500 mb-4">
            Add-ons appear as optional extras on the registration form (e.g. workshops, meals, materials).
          </p>
          <form onSubmit={handleAdd} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                required
                placeholder="e.g. Workshop — Python Basics"
                className="input w-full"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description (optional)</label>
              <input
                type="text"
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Brief description of what's included"
                className="input w-full"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Price (USD)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  placeholder="0.00"
                  className="input w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Capacity (leave blank for unlimited)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.quantity_available}
                  onChange={e => setForm(f => ({ ...f, quantity_available: e.target.value }))}
                  placeholder="Unlimited"
                  className="input w-full"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary w-full"
            >
              {saving ? 'Saving…' : 'Add Add-on'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
