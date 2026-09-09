'use client'

import { useState, useEffect } from 'react'
import DashboardLayout from './DashboardLayout'
import Link from 'next/link'

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatBytes(bytes) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const EXT_ICONS = { pdf: '📄', pptx: '📊', ppt: '📊', docx: '📝', doc: '📝', xlsx: '📈', xls: '📈', mp4: '🎬', webm: '🎬', txt: '📃', png: '🖼️', jpg: '🖼️', jpeg: '🖼️', gif: '🖼️' }
function fileIcon(name) { return EXT_ICONS[(name || '').split('.').pop()?.toLowerCase()] || '📎' }

export default function SpeakerDashboard({ user, profile }) {
  const [events, setEvents] = useState([])
  const [sessions, setSessions] = useState([])
  const [uploads, setUploads] = useState([])
  const [activeEventId, setActiveEventId] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(null)

  const navigation = [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Speaker Portal', href: '/speaker' },
    { label: 'Browse Events', href: '/browse' },
  ]

  async function loadUploads(eventId) {
    if (!eventId) return
    const res = await fetch(`/api/speaker/uploads?event_id=${eventId}`, { credentials: 'include' })
    if (res.ok) setUploads((await res.json()).files || [])
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    if (!file || !activeEventId) return
    setUploading(true); setUploadError('')
    const fd = new FormData()
    fd.append('file', file)
    fd.append('event_id', activeEventId)
    const res = await fetch('/api/speaker/uploads', { method: 'POST', credentials: 'include', body: fd })
    if (res.ok) await loadUploads(activeEventId)
    else setUploadError((await res.json().catch(() => ({}))).error || 'Upload failed')
    setUploading(false)
    e.target.value = ''
  }

  async function handleDelete(path) {
    if (!confirm('Delete this file?')) return
    setDeleting(path)
    await fetch(`/api/speaker/uploads?path=${encodeURIComponent(path)}`, { method: 'DELETE', credentials: 'include' })
    setUploads(prev => prev.filter(f => f.path !== path))
    setDeleting(null)
  }

  useEffect(() => {
    async function load() {
      const [regRes, sessRes] = await Promise.all([
        fetch('/api/registrations', { credentials: 'include' }),
        fetch('/api/speaker/sessions', { credentials: 'include' }),
      ])
      const evList = regRes.ok ? ((await regRes.json()).registrations || []).map(r => r.events).filter(Boolean) : []
      setEvents(evList)
      if (evList.length > 0 && !activeEventId) {
        setActiveEventId(evList[0].id)
        const filesRes = await fetch(`/api/speaker/uploads?event_id=${evList[0].id}`, { credentials: 'include' })
        if (filesRes.ok) setUploads((await filesRes.json()).files || [])
      }
      if (sessRes.ok) setSessions((await sessRes.json()).sessions || [])
      setLoading(false)
    }
    Promise.resolve().then(() => load())
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function switchEvent(id) {
    setActiveEventId(id)
    await loadUploads(id)
  }

  return (
    <DashboardLayout user={user} profile={profile} navigation={navigation}>
      <div className="space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome back, {profile?.first_name || 'Speaker'}!
          </h1>
          <p className="text-gray-500 text-sm mt-1">Manage your sessions, slides, and speaker materials.</p>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {[
            { label: 'Sessions', value: sessions.length, color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
            { label: 'Events', value: events.length, color: 'bg-blue-50 text-blue-700 border-blue-200' },
            { label: 'Uploaded Files', value: uploads.length, color: 'bg-purple-50 text-purple-700 border-purple-200' },
          ].map(s => (
            <div key={s.label} className={`rounded-xl border p-4 ${s.color}`}>
              <p className="text-2xl font-bold font-mono">{loading ? '…' : s.value}</p>
              <p className="text-xs font-semibold mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Sessions */}
        {sessions.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-gray-900 mb-3">Your Sessions</h2>
            <div className="space-y-3">
              {sessions.map(s => (
                <div key={s.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm">{s.title}</p>
                      {s.events?.title && <p className="text-xs text-gray-400 mt-0.5">{s.events.title}</p>}
                      <div className="flex flex-wrap gap-x-4 text-xs text-gray-500 mt-1.5">
                        {s.session_start && <span>🕐 {fmtDate(s.session_start)}</span>}
                        {s.location && <span>📍 {s.location}</span>}
                        {s.session_start && s.session_end && (
                          <span>⏱ {Math.round((new Date(s.session_end) - new Date(s.session_start)) / 60000)}min</span>
                        )}
                      </div>
                      {s.description && <p className="text-xs text-gray-400 mt-1.5 line-clamp-2">{s.description}</p>}
                    </div>
                    {s.status && (
                      <span className={`text-xs px-2 py-0.5 rounded-full border font-medium flex-shrink-0 ${
                        s.status === 'confirmed' ? 'bg-green-50 text-green-700 border-green-200' :
                        s.status === 'draft' ? 'bg-gray-50 text-gray-600 border-gray-200' :
                        'bg-yellow-50 text-yellow-700 border-yellow-200'
                      }`}>
                        {s.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* File uploads */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-gray-900">Documents &amp; Slides</h2>
            {events.length > 1 && (
              <select
                value={activeEventId || ''}
                onChange={e => switchEvent(e.target.value)}
                className="text-xs border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {events.map(ev => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
              </select>
            )}
          </div>

          {events.length === 0 && !loading ? (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-8 text-center">
              <p className="text-gray-500 text-sm">Register for an event to upload speaker materials.</p>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4">
              {uploadError && (
                <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">{uploadError}</div>
              )}

              <label className={`flex items-center gap-3 px-4 py-3 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${uploading ? 'border-gray-200 bg-gray-50 cursor-not-allowed' : 'border-primary/30 hover:border-primary/60 hover:bg-primary/5'}`}>
                <input type="file" className="sr-only" onChange={handleUpload} disabled={uploading || !activeEventId}
                  accept=".pdf,.pptx,.ppt,.docx,.doc,.xlsx,.xls,.txt,.png,.jpg,.jpeg,.gif,.mp4,.webm" />
                <span className="text-xl">{uploading ? '⏳' : '📤'}</span>
                <span className="text-sm text-gray-600">{uploading ? 'Uploading…' : 'Click to upload slides, PDFs, or other materials'}</span>
              </label>

              {uploads.length > 0 ? (
                <ul className="space-y-2">
                  {uploads.map(f => (
                    <li key={f.path} className="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0">
                      <span className="text-xl flex-shrink-0">{fileIcon(f.name)}</span>
                      <div className="flex-1 min-w-0">
                        {f.url ? (
                          <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:underline truncate block">
                            {f.name}
                          </a>
                        ) : (
                          <p className="text-sm font-medium text-gray-700 truncate">{f.name}</p>
                        )}
                        {f.size && <p className="text-xs text-gray-400">{formatBytes(f.size)}</p>}
                      </div>
                      <button
                        onClick={() => handleDelete(f.path)}
                        disabled={deleting === f.path}
                        className="text-xs text-red-400 hover:text-red-600 disabled:opacity-50 flex-shrink-0"
                      >
                        {deleting === f.path ? '…' : 'Delete'}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-400 text-center py-2">No files uploaded yet.</p>
              )}
            </div>
          )}
        </section>

        {/* Quick links */}
        <section>
          <h2 className="text-base font-semibold text-gray-900 mb-3">Quick Links</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { href: '/speaker', label: 'Full Speaker Portal', icon: '🎤' },
              { href: '/browse', label: 'Browse Events', icon: '🔍' },
              { href: '/profile', label: 'My Profile', icon: '👤' },
            ].map(l => (
              <Link key={l.href} href={l.href} className="bg-white border border-gray-200 rounded-xl p-4 text-center hover:border-primary/40 hover:shadow-sm transition-all">
                <div className="text-2xl mb-1">{l.icon}</div>
                <p className="text-sm font-medium text-gray-700">{l.label}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </DashboardLayout>
  )
}
