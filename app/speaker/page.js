'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

export default function SpeakerPortalPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [speakers, setSpeakers] = useState([])
  const [editing, setEditing] = useState(null) // speaker.id currently being edited
  const [draft, setDraft] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    (async () => {
      try {
        const user = await getCurrentUser()
        if (!user) {
          router.push('/login?redirectTo=/speaker')
          return
        }
        const profile = await getUserProfile(user.id)
        if (!profile || !['speaker', 'admin', 'super_admin'].includes(profile.role)) {
          router.push('/unauthorized')
          return
        }
        await loadSpeakers()
      } catch (err) {
        console.error(err)
        setError('Could not load speaker data.')
      } finally {
        setLoading(false)
      }
    })()
  }, [router])

  const loadSpeakers = async () => {
    const res = await fetch('/api/speaker/me', { credentials: 'include' })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error || 'Load failed')
    }
    const data = await res.json()
    setSpeakers(data.speakers || [])
  }

  const startEdit = (speaker) => {
    setEditing(speaker.id)
    setDraft({
      presentation_title: speaker.presentation_title || '',
      presentation_description: speaker.presentation_description || '',
      presentation_slides_url: speaker.presentation_slides_url || '',
      bio: speaker.bio || '',
      title: speaker.title || '',
      company: speaker.company || ''
    })
    setError('')
  }

  const cancelEdit = () => {
    setEditing(null)
    setDraft({})
    setError('')
  }

  const saveEdit = async (speakerId) => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/speaker/${speakerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(draft)
      })
      const body = await res.json()
      if (!res.ok) {
        setError(body.error || 'Save failed')
        return
      }
      // Merge updated row back into state
      setSpeakers((prev) => prev.map((s) =>
        s.id === speakerId ? { ...s, ...body.speaker } : s
      ))
      setEditing(null)
      setDraft({})
    } catch (err) {
      setError('Network error — try again')
    } finally {
      setSaving(false)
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
            <h1 className="text-3xl font-bold text-gray-900">Speaker Portal</h1>
            <p className="text-gray-600 text-sm">Manage your speaking engagements and presentation details.</p>
          </div>
          <Link href="/dashboard" className="text-sm text-primary hover:text-primary-600">
            ← Dashboard
          </Link>
        </div>

        {error && (
          <div className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {speakers.length === 0 ? (
          <div className="card p-12 text-center">
            <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No speaking engagements yet</h3>
            <p className="text-gray-600">
              You&apos;ll see your sessions here when an organizer adds you as a speaker for their event.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {speakers.map((sp) => (
              <div key={sp.id} className="card p-6">
                {/* Event header */}
                <div className="flex flex-col md:flex-row md:items-start md:justify-between mb-4 pb-4 border-b border-gray-200">
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">
                      {sp.event?.title || 'Untitled Event'}
                    </h2>
                    {sp.event?.start_date && (
                      <p className="text-sm text-gray-600">
                        {new Date(sp.event.start_date).toLocaleDateString('en-US', {
                          weekday: 'short',
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}
                        {sp.event.venue_city && ` · ${sp.event.venue_city}`}
                        {sp.event.is_virtual && ' · Virtual'}
                      </p>
                    )}
                  </div>
                  <span className={`mt-2 md:mt-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    sp.status === 'confirmed' ? 'bg-green-100 text-green-800' :
                    sp.status === 'declined' ? 'bg-red-100 text-red-800' :
                    'bg-yellow-100 text-yellow-800'
                  }`}>
                    {sp.status || 'pending'}
                  </span>
                </div>

                {/* Assigned sessions */}
                {sp.sessions && sp.sessions.length > 0 && (
                  <div className="mb-5 pb-4 border-b border-gray-200">
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Your Assigned Sessions</h3>
                    <div className="space-y-2">
                      {sp.sessions.map((sess) => {
                        const start = new Date(sess.starts_at)
                        const end = new Date(sess.ends_at)
                        const dur = Math.round((end - start) / 60000)
                        const typeColors = {
                          talk: 'bg-blue-100 text-blue-700',
                          workshop: 'bg-purple-100 text-purple-700',
                          panel: 'bg-green-100 text-green-700',
                          keynote: 'bg-yellow-100 text-yellow-800',
                          break: 'bg-gray-100 text-gray-600',
                          other: 'bg-gray-100 text-gray-600',
                        }
                        return (
                          <div key={sess.id} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize flex-shrink-0 mt-0.5 ${typeColors[sess.session_type] || typeColors.other}`}>
                              {sess.session_type}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900">{sess.title}</p>
                              <p className="text-xs text-gray-500 mt-0.5">
                                {start.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                                {' · '}{dur} min
                                {sess.location && ` · ${sess.location}`}
                              </p>
                              {sess.description && <p className="text-xs text-gray-400 mt-1 line-clamp-2">{sess.description}</p>}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {editing === sp.id ? (
                  <div className="space-y-4">
                    <Input
                      label="Your role / title"
                      value={draft.title}
                      onChange={(v) => setDraft({ ...draft, title: v })}
                      placeholder="e.g. Keynote Speaker"
                    />
                    <Input
                      label="Company"
                      value={draft.company}
                      onChange={(v) => setDraft({ ...draft, company: v })}
                    />
                    <Textarea
                      label="Short bio"
                      value={draft.bio}
                      onChange={(v) => setDraft({ ...draft, bio: v })}
                      rows={3}
                    />
                    <Input
                      label="Presentation title"
                      value={draft.presentation_title}
                      onChange={(v) => setDraft({ ...draft, presentation_title: v })}
                    />
                    <Textarea
                      label="Presentation description"
                      value={draft.presentation_description}
                      onChange={(v) => setDraft({ ...draft, presentation_description: v })}
                      rows={4}
                    />
                    <Input
                      label="Slides URL"
                      value={draft.presentation_slides_url}
                      onChange={(v) => setDraft({ ...draft, presentation_slides_url: v })}
                      placeholder="https://..."
                    />

                    <div className="flex gap-3 pt-2">
                      <button
                        onClick={() => saveEdit(sp.id)}
                        disabled={saving}
                        className="btn-primary"
                      >
                        {saving ? 'Saving…' : 'Save changes'}
                      </button>
                      <button
                        onClick={cancelEdit}
                        disabled={saving}
                        className="btn-outline"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 text-sm">
                    <Row label="Role" value={sp.title} />
                    <Row label="Company" value={sp.company} />
                    <Row label="Bio" value={sp.bio} multiline />
                    <Row label="Presentation" value={sp.presentation_title} />
                    <Row label="Description" value={sp.presentation_description} multiline />
                    <Row
                      label="Slides"
                      value={sp.presentation_slides_url}
                      isLink={!!sp.presentation_slides_url}
                    />

                    <div className="pt-3">
                      <button onClick={() => startEdit(sp)} className="btn-outline text-sm">
                        Edit my details
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Input({ label, value, onChange, placeholder = '' }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
      <input
        type="text"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input"
      />
    </div>
  )
}

function Textarea({ label, value, onChange, rows = 3 }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
      <textarea
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="input"
      />
    </div>
  )
}

function Row({ label, value, multiline = false, isLink = false }) {
  if (!value) {
    return (
      <div className="flex gap-2">
        <span className="text-gray-500 w-32 shrink-0">{label}</span>
        <span className="text-gray-400 italic">Not set</span>
      </div>
    )
  }
  return (
    <div className={multiline ? 'flex flex-col gap-1' : 'flex gap-2'}>
      <span className="text-gray-500 w-32 shrink-0">{label}</span>
      {isLink ? (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:text-primary-600 break-all"
        >
          {value}
        </a>
      ) : (
        <span className={`text-gray-900 ${multiline ? 'whitespace-pre-wrap' : ''}`}>{value}</span>
      )}
    </div>
  )
}
