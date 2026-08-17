'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'
import ImageUpload from '@/components/ui/ImageUpload'

export default function CreateEventPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)

  // Organizer assignment (super_admin only)
  const [assignedOrganizer, setAssignedOrganizer] = useState(null)
  const [orgSearch, setOrgSearch] = useState('')
  const [orgResults, setOrgResults] = useState([])
  const [orgSearching, setOrgSearching] = useState(false)
  const [showOrgDropdown, setShowOrgDropdown] = useState(false)
  const orgSearchRef = useRef(null)
  const debounceRef = useRef(null)

  useEffect(() => {
    getCurrentUser().then(user => {
      if (!user) return
      const supabase = createClient()
      supabase
        .from('user_profiles')
        .select('role')
        .eq('id', user.id)
        .single()
        .then(({ data }) => {
          if (data?.role === 'super_admin') setIsSuperAdmin(true)
        })
    })
  }, [])

  const searchOrganizers = useCallback((query) => {
    clearTimeout(debounceRef.current)
    if (query.length < 2) { setOrgResults([]); setShowOrgDropdown(false); return }
    debounceRef.current = setTimeout(async () => {
      setOrgSearching(true)
      try {
        const res = await fetch(`/api/admin/organizers/search?q=${encodeURIComponent(query)}`, { credentials: 'include' })
        const data = await res.json()
        setOrgResults(data.organizers || [])
        setShowOrgDropdown(true)
      } catch {
        setOrgResults([])
      } finally {
        setOrgSearching(false)
      }
    }, 300)
  }, [])

  const selectOrganizer = (org) => {
    setAssignedOrganizer(org)
    setOrgSearch('')
    setOrgResults([])
    setShowOrgDropdown(false)
  }

  const clearOrganizer = () => {
    setAssignedOrganizer(null)
    setOrgSearch('')
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (orgSearchRef.current && !orgSearchRef.current.contains(e.target)) {
        setShowOrgDropdown(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const [formData, setFormData] = useState({
    // Basic Information
    title: '',
    description: '',
    short_description: '',
    start_date: '',
    end_date: '',
    timezone: 'UTC',

    // Venue Information
    is_virtual: false,
    venue_name: '',
    venue_address: '',
    venue_city: '',
    venue_state: '',
    venue_country: '',
    venue_postal_code: '',
    virtual_platform: '',
    virtual_link: '',

    // Registration Settings
    max_attendees: '',
    registration_start_date: '',
    registration_end_date: '',

    // Tax Settings
    tax_enabled: false,
    tax_rate: '',
    tax_label: 'Sales Tax',

    // Contact & Media
    contact_email: '',
    website_url: '',
    featured_image_url: '',
    banner_image_url: '',
    tags: ''
  })

  // Ticket types — organizer can add one or more. Defaults to a single free
  // "General Admission" row so registration isn't blocked.
  const [ticketTypes, setTicketTypes] = useState([
    {
      name: 'General Admission',
      description: '',
      price: '0',
      quantity_available: '',
      includes_items: ''
    }
  ])

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
  }

  const handleTicketChange = (index, field, value) => {
    setTicketTypes(prev => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  const addTicketType = () => {
    setTicketTypes(prev => ([
      ...prev,
      { name: '', description: '', price: '0', quantity_available: '', includes_items: '' }
    ]))
  }

  const removeTicketType = (index) => {
    setTicketTypes(prev => prev.filter((_, i) => i !== index))
  }

  const generateSlug = (title) => {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9 -]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)

    try {
      const user = await getCurrentUser()
      if (!user) {
        router.push('/login')
        return
      }

      // Prepare event data
      const eventData = {
        ...formData,
        slug: generateSlug(formData.title),
        max_attendees: formData.max_attendees ? parseInt(formData.max_attendees) : null,
        tags: formData.tags ? formData.tags.split(',').map(tag => tag.trim()) : [],
        created_by: user.id,
        status: 'published',
        ...(assignedOrganizer ? { assigned_to: assignedOrganizer.id } : {})
      }

      // Remove empty fields
      Object.keys(eventData).forEach(key => {
        if (eventData[key] === '') {
          delete eventData[key]
        }
      })

      // Use server API so service role can bypass RLS and apply role-based logic
      const response = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(eventData)
      })

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}))
        throw new Error(errBody.error || 'Failed to create event')
      }

      const { event } = await response.json()

      // Insert ticket types tied to the new event. Filter out rows the user
      // never named. If the resulting list is empty, fall back to one
      // free "General Admission" ticket so the event is actually registerable.
      const cleanedTickets = ticketTypes
        .filter(t => t.name && t.name.trim() !== '')
        .map(t => ({
          event_id: event.id,
          name: t.name.trim(),
          description: t.description?.trim() || null,
          price: t.price === '' ? 0 : parseFloat(t.price) || 0,
          quantity_available: t.quantity_available ? parseInt(t.quantity_available) : null,
          quantity_sold: 0,
          includes_items: t.includes_items
            ? t.includes_items.split(',').map(s => s.trim()).filter(Boolean)
            : [],
          is_active: true
        }))

      const ticketsToInsert = cleanedTickets.length > 0 ? cleanedTickets : [{
        event_id: event.id,
        name: 'General Admission',
        description: null,
        price: 0,
        quantity_available: null,
        quantity_sold: 0,
        includes_items: [],
        is_active: true
      }]

      const supabase = createClient()
      const { error: ticketError } = await supabase
        .from('ticket_types')
        .insert(ticketsToInsert)

      if (ticketError) {
        console.error('Error inserting ticket types:', ticketError)
        alert('Event created, but ticket types could not be saved. You can add them on the edit page.')
      }

      // Redirect to event edit/management page
      router.push(`/events/${event.id}/edit`)
    } catch (error) {
      console.error('Error creating event:', error)
      alert(error?.message || 'Failed to create event. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-green-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-gray-900">Create New Event</h1>
            <button
              onClick={() => router.back()}
              className="text-gray-600 hover:text-gray-900"
            >
              ← Back
            </button>
          </div>
        </div>
      </header>

      {/* Form */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handleSubmit} className="space-y-8">

          {/* Assign to Organizer — super_admin only */}
          {isSuperAdmin && (
            <div className="card p-6 border-2 border-blue-100 bg-blue-50/40">
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold">SA</span>
                <h2 className="text-lg font-semibold text-gray-900">Assign to Organizer</h2>
              </div>
              <p className="text-sm text-gray-500 mb-4">
                Search for an organizer to post this event under their account. The event will appear in their dashboard as if they created it.
              </p>

              {assignedOrganizer ? (
                <div className="flex items-center justify-between bg-white border border-blue-200 rounded-lg px-4 py-3">
                  <div>
                    <p className="font-medium text-gray-900">{assignedOrganizer.name}</p>
                    <p className="text-sm text-gray-500">
                      {[assignedOrganizer.company, assignedOrganizer.email].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearOrganizer}
                    className="text-sm text-red-500 hover:text-red-700 font-medium ml-4"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="relative" ref={orgSearchRef}>
                  <div className="relative">
                    <input
                      type="text"
                      value={orgSearch}
                      onChange={(e) => {
                        setOrgSearch(e.target.value)
                        searchOrganizers(e.target.value)
                      }}
                      onFocus={() => orgResults.length > 0 && setShowOrgDropdown(true)}
                      className="input pr-10"
                      placeholder="Search by name, company, or email..."
                    />
                    {orgSearching && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                      </div>
                    )}
                  </div>

                  {showOrgDropdown && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
                      {orgResults.length === 0 ? (
                        <div className="px-4 py-3 text-sm text-gray-500">No organizers found</div>
                      ) : (
                        orgResults.map(org => (
                          <button
                            key={org.id}
                            type="button"
                            onClick={() => selectOrganizer(org)}
                            className="w-full text-left px-4 py-3 hover:bg-blue-50 border-b border-gray-100 last:border-0 transition-colors"
                          >
                            <p className="font-medium text-gray-900 text-sm">{org.name}</p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {[org.company, org.email].filter(Boolean).join(' · ')}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {!assignedOrganizer && (
                    <p className="text-xs text-amber-600 mt-2">
                      ⚠ If no organizer is selected, the event will be posted under your super admin account.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Basic Information */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Basic Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Event Title *
                </label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  required
                  className="input"
                  placeholder="Enter event title"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Short Description
                </label>
                <input
                  type="text"
                  name="short_description"
                  value={formData.short_description}
                  onChange={handleInputChange}
                  className="input"
                  placeholder="Brief description for event listings"
                  maxLength={200}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Full Description
                </label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows={4}
                  className="input"
                  placeholder="Detailed event description"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Start Date & Time *
                </label>
                <input
                  type="datetime-local"
                  name="start_date"
                  value={formData.start_date}
                  onChange={handleInputChange}
                  required
                  className="input"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  End Date & Time *
                </label>
                <input
                  type="datetime-local"
                  name="end_date"
                  value={formData.end_date}
                  onChange={handleInputChange}
                  required
                  className="input"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Timezone
                </label>
                <select
                  name="timezone"
                  value={formData.timezone}
                  onChange={handleInputChange}
                  className="input"
                >
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">Eastern Time</option>
                  <option value="America/Chicago">Central Time</option>
                  <option value="America/Denver">Mountain Time</option>
                  <option value="America/Los_Angeles">Pacific Time</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  name="tags"
                  value={formData.tags}
                  onChange={handleInputChange}
                  className="input"
                  placeholder="technology, conference, networking"
                />
              </div>
            </div>
          </div>

          {/* Venue Information */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Venue Information</h2>

            <div className="mb-4">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  name="is_virtual"
                  checked={formData.is_virtual}
                  onChange={handleInputChange}
                  className="mr-2"
                />
                <span className="text-sm font-medium text-gray-700">This is a virtual event</span>
              </label>
            </div>

            {formData.is_virtual ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Virtual Platform
                  </label>
                  <input
                    type="text"
                    name="virtual_platform"
                    value={formData.virtual_platform}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="Zoom, Teams, etc."
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Meeting Link
                  </label>
                  <input
                    type="url"
                    name="virtual_link"
                    value={formData.virtual_link}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="https://zoom.us/..."
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Venue Name *
                  </label>
                  <input
                    type="text"
                    name="venue_name"
                    value={formData.venue_name}
                    onChange={handleInputChange}
                    required={!formData.is_virtual}
                    className="input"
                    placeholder="Convention Center, Hotel Name, etc."
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Address
                  </label>
                  <input
                    type="text"
                    name="venue_address"
                    value={formData.venue_address}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="Street address"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    City
                  </label>
                  <input
                    type="text"
                    name="venue_city"
                    value={formData.venue_city}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="City"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    State/Province
                  </label>
                  <input
                    type="text"
                    name="venue_state"
                    value={formData.venue_state}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="State or Province"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Country
                  </label>
                  <input
                    type="text"
                    name="venue_country"
                    value={formData.venue_country}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="Country"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Postal Code
                  </label>
                  <input
                    type="text"
                    name="venue_postal_code"
                    value={formData.venue_postal_code}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="ZIP/Postal Code"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Registration Settings */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Registration Settings</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Maximum Attendees
                </label>
                <input
                  type="number"
                  name="max_attendees"
                  value={formData.max_attendees}
                  onChange={handleInputChange}
                  className="input"
                  placeholder="Leave empty for unlimited"
                  min="1"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Registration Opens
                </label>
                <input
                  type="datetime-local"
                  name="registration_start_date"
                  value={formData.registration_start_date}
                  onChange={handleInputChange}
                  className="input"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Registration Closes
                </label>
                <input
                  type="datetime-local"
                  name="registration_end_date"
                  value={formData.registration_end_date}
                  onChange={handleInputChange}
                  className="input"
                />
              </div>
            </div>
          </div>

          {/* Ticket Types */}
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Ticket Types</h2>
                <p className="text-sm text-gray-500">
                  Add one or more ticket tiers attendees can register for. Leave the row named &quot;General Admission&quot; with price 0 to keep it free.
                </p>
              </div>
              <button
                type="button"
                onClick={addTicketType}
                className="btn-outline text-sm"
              >
                + Add Ticket Type
              </button>
            </div>

            <div className="space-y-4">
              {ticketTypes.map((ticket, index) => (
                <div key={index} className="border border-gray-200 rounded-lg p-4 bg-gray-50/50">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-medium text-gray-700">
                      Ticket #{index + 1}
                    </h3>
                    {ticketTypes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeTicketType(index)}
                        className="text-sm text-red-600 hover:text-red-800"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Name *
                      </label>
                      <input
                        type="text"
                        value={ticket.name}
                        onChange={(e) => handleTicketChange(index, 'name', e.target.value)}
                        className="input"
                        placeholder="e.g. Early Bird, VIP, Student"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Price (USD)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={ticket.price}
                        onChange={(e) => handleTicketChange(index, 'price', e.target.value)}
                        className="input"
                        placeholder="0 for free"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Description
                      </label>
                      <input
                        type="text"
                        value={ticket.description}
                        onChange={(e) => handleTicketChange(index, 'description', e.target.value)}
                        className="input"
                        placeholder="What does this ticket offer?"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Quantity Available
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={ticket.quantity_available}
                        onChange={(e) => handleTicketChange(index, 'quantity_available', e.target.value)}
                        className="input"
                        placeholder="Leave empty for unlimited"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Includes (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={ticket.includes_items}
                        onChange={(e) => handleTicketChange(index, 'includes_items', e.target.value)}
                        className="input"
                        placeholder="Lunch, T-shirt, Swag bag"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tax Settings */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Tax Settings</h2>
            <p className="text-sm text-gray-500 mb-4">
              You are the organizer and merchant of record for your events. If your local requirements call for tax, enable it here.
            </p>

            <div className="flex items-center mb-4">
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, tax_enabled: !prev.tax_enabled }))}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${formData.tax_enabled ? 'bg-green-500' : 'bg-gray-300'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${formData.tax_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
              <span className="ml-3 text-sm font-medium text-gray-700">Apply tax to registration payments</span>
            </div>

            {formData.tax_enabled && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    name="tax_rate"
                    min="0"
                    max="100"
                    step="0.01"
                    value={formData.tax_rate}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="e.g. 8.25"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Tax Label
                  </label>
                  <input
                    type="text"
                    name="tax_label"
                    value={formData.tax_label}
                    onChange={handleInputChange}
                    className="input"
                    placeholder="e.g. Sales Tax, GST, VAT"
                  />
                </div>
                <div className="md:col-span-2">
                  <div className="flex items-start text-xs text-yellow-800 bg-yellow-100 p-3 rounded-lg">
                    <svg className="w-4 h-4 mr-2 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd"/></svg>
                    <span>Check your local requirements before collecting tax. You are responsible for determining whether tax applies and for remitting collected tax to the appropriate authority.</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Contact & Media */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Contact & Media</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Contact Email
                </label>
                <input
                  type="email"
                  name="contact_email"
                  value={formData.contact_email}
                  onChange={handleInputChange}
                  className="input"
                  placeholder="contact@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Website URL
                </label>
                <input
                  type="url"
                  name="website_url"
                  value={formData.website_url}
                  onChange={handleInputChange}
                  className="input"
                  placeholder="https://example.com"
                />
              </div>

              <div className="md:col-span-2">
                <ImageUpload
                  label="Featured Image"
                  folder="events/featured"
                  value={formData.featured_image_url}
                  onChange={(url) => setFormData(prev => ({ ...prev, featured_image_url: url }))}
                  placeholder="Click to upload the main event image"
                />
              </div>

              <div className="md:col-span-2">
                <ImageUpload
                  label="Banner Image (wide hero)"
                  folder="events/banner"
                  value={formData.banner_image_url}
                  onChange={(url) => setFormData(prev => ({ ...prev, banner_image_url: url }))}
                  placeholder="Optional — wide banner shown at the top of the event page"
                />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() => router.back()}
              className="btn-outline"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={loading}
            >
              {loading ? 'Creating...' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
