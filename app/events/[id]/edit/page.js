'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import { ArrowLeftIcon } from '@/components/ui/Icons'
import ImageUpload from '@/components/ui/ImageUpload'

export default function EditEventPage() {
  const params = useParams()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [eventData, setEventData] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [limitModal, setLimitModal] = useState(null) // { active, limit }
  const [addingSlot, setAddingSlot] = useState(false)
  const [form, setForm] = useState({
    name: '',
    description: '',
    start_date: '',
    end_date: '',
    venue: '',
    address: '',
    city: '',
    country: '',
    capacity: '',
    banner_url: '',
    status: 'draft',
    is_virtual: false,
    virtual_platform: '',
    virtual_url: ''
  })

  useEffect(() => {
    const load = async () => {
      try {
        const user = await getCurrentUser()
        if (!user) {
          router.push('/login')
          return
        }
        const profile = await getUserProfile(user.id)
        setUserRole(profile?.role)

        const res = await fetch(`/api/events/${params.id}`, { credentials: 'include' })
        if (res.status === 401) {
          router.push('/login')
          return
        }
        if (res.status === 403) {
          router.push('/unauthorized')
          return
        }
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          setError(body.error || `Failed to load event (HTTP ${res.status})`)
          return
        }
        const { event } = await res.json()
        setEventData(event)
        setForm({
          name: event.title || event.name || '',
          description: event.description || '',
          start_date: event.start_date ? event.start_date.slice(0, 16) : '',
          end_date: event.end_date ? event.end_date.slice(0, 16) : '',
          venue: event.venue_name || event.venue || '',
          address: event.venue_address || event.address || '',
          city: event.venue_city || event.city || '',
          country: event.venue_country || event.country || '',
          capacity: event.max_attendees ?? event.capacity ?? '',
          banner_url: event.featured_image_url || event.banner_url || '',
          status: event.status || 'draft',
          is_virtual: event.is_virtual || false,
          virtual_platform: event.virtual_platform || '',
          virtual_url: event.virtual_link || event.virtual_url || ''
        })
      } catch (err) {
        setError('Error loading event')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params.id, router])

  const handleAddSlot = async () => {
    setAddingSlot(true)
    try {
      const res = await fetch('/api/stripe/add-event-slot', {
        method: 'POST',
        credentials: 'include',
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Failed to start checkout')
      window.location.href = body.url
    } catch (err) {
      setError(err.message)
      setLimitModal(null)
    } finally {
      setAddingSlot(false)
    }
  }

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: form.name,
        description: form.description,
        start_date: form.start_date,
        end_date: form.end_date,
        venue: form.venue,
        address: form.address,
        city: form.city,
        country: form.country,
        capacity: form.capacity === '' ? null : Number(form.capacity),
        banner_url: form.banner_url,
        status: form.status,
        is_virtual: form.is_virtual,
        virtual_platform: form.virtual_platform,
        virtual_url: form.virtual_url
      }

      const res = await fetch(`/api/events/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      })

      if (res.status === 402) {
        const body = await res.json().catch(() => ({}))
        setLimitModal({ active: body.active ?? 1, limit: body.limit ?? 1, message: body.message })
        return
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to save event')
      }

      router.push(`/events/${params.id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-secondary-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-secondary-50 to-primary-100">
      <header className="bg-white shadow-md border-b border-primary-100">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Link href={userRole === 'admin' ? '/events' : '/organizer/events'} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                <ArrowLeftIcon className="w-5 h-5 text-gray-600" />
              </Link>
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-primary-600 to-secondary-600 bg-clip-text text-transparent">
                  Edit Event
                </h1>
                {eventData && (
                  <p className="text-gray-600 mt-1">Current status: <span className="font-medium">{eventData.status}</span></p>
                )}
              </div>
            </div>
            <Link
              href={`/events/${params.id}/discounts`}
              className="text-sm text-primary hover:text-primary-600 whitespace-nowrap"
            >
              Discount Codes →
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow-md border border-gray-200 p-8">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-sm">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                className="input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={4}
                className="input"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Start</label>
                <input
                  type="datetime-local"
                  name="start_date"
                  value={form.start_date}
                  onChange={handleChange}
                  required
                  className="input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">End</label>
                <input
                  type="datetime-local"
                  name="end_date"
                  value={form.end_date}
                  onChange={handleChange}
                  required
                  className="input"
                />
              </div>
            </div>

            {/* Virtual Event Toggle */}
            <div className="flex items-center gap-3 mb-2">
              <input
                type="checkbox"
                id="is_virtual"
                name="is_virtual"
                checked={form.is_virtual}
                onChange={handleChange}
                className="w-5 h-5 text-primary-600 rounded focus:ring-2 focus:ring-primary-500"
              />
              <label htmlFor="is_virtual" className="text-sm font-medium text-gray-700">
                This is a virtual event
              </label>
            </div>

            {form.is_virtual ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Virtual Platform</label>
                  <input
                    type="text"
                    name="virtual_platform"
                    value={form.virtual_platform}
                    onChange={handleChange}
                    placeholder="Zoom, Google Meet, Teams, etc."
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Virtual Event URL</label>
                  <input
                    type="url"
                    name="virtual_url"
                    value={form.virtual_url}
                    onChange={handleChange}
                    placeholder="https://zoom.us/j/..."
                    className="input"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Venue</label>
                  <input
                    type="text"
                    name="venue"
                    value={form.venue}
                    onChange={handleChange}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Address</label>
                  <input
                    type="text"
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
                  <input
                    type="text"
                    name="city"
                    value={form.city}
                    onChange={handleChange}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Country</label>
                  <input
                    type="text"
                    name="country"
                    value={form.country}
                    onChange={handleChange}
                    className="input"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Capacity</label>
                <input
                  type="number"
                  name="capacity"
                  value={form.capacity}
                  onChange={handleChange}
                  className="input"
                  min={0}
                />
              </div>
              <div>
                <ImageUpload
                  label="Banner / featured image"
                  folder="events/featured"
                  value={form.banner_url}
                  onChange={(url) => setForm((prev) => ({ ...prev, banner_url: url }))}
                  placeholder="Click to upload the event image"
                />
              </div>
            </div>

            {eventData && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                  className="input"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="registration_open">Registration Open</option>
                  <option value="registration_closed">Registration Closed</option>
                  <option value="ongoing">Ongoing</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            )}

            <div className="border-t pt-6 flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 px-6 py-3 bg-gradient-to-r from-primary-600 to-primary-700 text-white rounded-lg hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <Link 
                href={userRole === 'admin' ? '/events' : '/organizer/events'}
                className="px-6 py-3 bg-white text-gray-700 border-2 border-gray-300 rounded-lg hover:bg-gray-50 hover:shadow-md transition-all font-medium text-center"
              >
                Cancel
              </Link>
            </div>
          </form>
        </div>
      </main>

      {/* Active event limit upgrade modal */}
      {limitModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-start gap-4 mb-4">
              <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900 mb-1">Active Event Limit Reached</h2>
                <p className="text-sm text-gray-600">
                  You currently have <strong>{limitModal.active}</strong> of <strong>{limitModal.limit}</strong> active event slot{limitModal.limit === 1 ? '' : 's'} in use.
                  To open registration for this event, either close another event or add an extra slot.
                </p>
              </div>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 mb-5 text-sm">
              <div className="flex justify-between items-center mb-1">
                <span className="text-gray-600">Active events included in your plan</span>
                <span className="font-semibold text-gray-900">{limitModal.limit}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Currently open for registration</span>
                <span className="font-semibold text-red-600">{limitModal.active}</span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                onClick={handleAddSlot}
                disabled={addingSlot}
                className="w-full py-3 bg-primary text-white font-semibold rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {addingSlot ? 'Redirecting to checkout…' : 'Add Extra Event Slot — $15/mo'}
              </button>
              <button
                onClick={() => setLimitModal(null)}
                className="w-full py-2.5 text-sm text-gray-500 hover:text-gray-700 font-medium"
              >
                Cancel — keep this event as draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}