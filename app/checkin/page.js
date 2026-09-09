'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'

const STAFF_ROLES = ['admin', 'super_admin', 'organizer', 'staff']
const SCAN_COOLDOWN_MS = 2000

export default function CheckinPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [code, setCode] = useState('')
  const [lookup, setLookup] = useState(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Walk-in registration state
  const [walkinEvents, setWalkinEvents] = useState([])
  const [walkinTickets, setWalkinTickets] = useState([])
  const [walkinForm, setWalkinForm] = useState({
    event_id: '', ticket_type_id: '', first_name: '', last_name: '', email: '', notes: ''
  })
  const [walkinWorking, setWalkinWorking] = useState(false)
  const [walkinResult, setWalkinResult] = useState(null)

  // Four input modes: 'type', 'camera', 'upload', 'walkin'
  const [mode, setMode] = useState('type')
  const [autoConfirm, setAutoConfirm] = useState(false)
  const scannerRef = useRef(null)
  const lastScannedAt = useRef(0)
  const lastScanned = useRef('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    (async () => {
      try {
        const user = await getCurrentUser()
        if (!user) {
          router.push('/login?redirectTo=/checkin')
          return
        }
        const profile = await getUserProfile(user.id)
        if (!profile || !STAFF_ROLES.includes(profile.role)) {
          router.push('/unauthorized')
          return
        }
        setAuthorized(true)
      } catch (err) {
        console.error(err)
        router.push('/dashboard')
      } finally {
        setLoading(false)
      }
    })()
  }, [router])

  // Load events when walk-in mode is activated
  useEffect(() => {
    if (mode !== 'walkin' || walkinEvents.length > 0) return
    fetch('/api/walkin', { credentials: 'include' })
      .then(r => r.json())
      .then(d => setWalkinEvents(d.events || []))
      .catch(() => {})
  }, [mode])

  // Load ticket types when an event is selected for walk-in
  useEffect(() => {
    if (!walkinForm.event_id) { setWalkinTickets([]); return }
    fetch(`/api/walkin?event_id=${walkinForm.event_id}`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => setWalkinTickets(d.ticket_types || []))
      .catch(() => {})
  }, [walkinForm.event_id])

  const handleWalkin = async (e) => {
    e.preventDefault()
    setWalkinWorking(true)
    setWalkinResult(null)
    try {
      const res = await fetch('/api/walkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(walkinForm)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Walk-in failed')
      setWalkinResult({ ok: true, data })
      setWalkinForm({ event_id: walkinForm.event_id, ticket_type_id: '', first_name: '', last_name: '', email: '', notes: '' })
    } catch (err) {
      setWalkinResult({ ok: false, message: err.message })
    } finally {
      setWalkinWorking(false)
    }
  }

  const reset = () => {
    setCode('')
    setLookup(null)
    setError('')
    setSuccess('')
    lastScanned.current = ''
    lastScannedAt.current = 0
  }

  // Both handlers accept an optional codeArg so camera scans can supply
  // a fresh code without depending on the `code` state being updated yet.
  const doLookup = async (codeArg) => {
    const target = (codeArg ?? code).trim()
    setError('')
    setSuccess('')
    setLookup(null)
    if (!target) return null

    setWorking(true)
    try {
      const res = await fetch(`/api/checkin?code=${encodeURIComponent(target)}`, {
        credentials: 'include'
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Lookup failed')
        return null
      }
      setLookup(data.registration)
      return data.registration
    } catch (err) {
      setError('Network error — try again')
      return null
    } finally {
      setWorking(false)
    }
  }

  const doConfirm = async (codeArg) => {
    const target = (codeArg ?? code).trim()
    setError('')
    setSuccess('')
    setWorking(true)
    try {
      const res = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code: target })
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Check-in failed')
        return
      }
      if (data.already) {
        setSuccess(`Re-checked in ${attendeeName(data.registration)}`)
      } else {
        setSuccess(`✓ Checked in ${attendeeName(data.registration)}`)
      }
      setLookup(data.registration)
    } catch (err) {
      setError('Network error — try again')
    } finally {
      setWorking(false)
    }
  }

  // Form-submit wrapper for the manual entry box
  const handleLookup = (e) => {
    e.preventDefault()
    return doLookup()
  }

  // Called by the camera scanner. Debounces same-code re-scans for
  // SCAN_COOLDOWN_MS so a steady QR in front of the camera doesn't
  // hammer the API.
  const handleScannedCode = async (text) => {
    if (!text) return
    const now = Date.now()
    if (text === lastScanned.current && now - lastScannedAt.current < SCAN_COOLDOWN_MS) {
      return
    }
    lastScanned.current = text
    lastScannedAt.current = now

    const cleaned = text.trim().toUpperCase()
    setCode(cleaned)
    if (autoConfirm) {
      await doConfirm(cleaned)
    } else {
      await doLookup(cleaned)
    }
  }

  // Mount / unmount the live camera scanner whenever mode === 'camera'.
  useEffect(() => {
    if (mode !== 'camera') return

    let cancelled = false
    let instance = null

    ;(async () => {
      try {
        const mod = await import('html5-qrcode')
        const { Html5Qrcode } = mod
        if (cancelled) return

        instance = new Html5Qrcode('qr-reader-region')
        scannerRef.current = instance

        await instance.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => { handleScannedCode(decodedText) },
          () => { /* ignore per-frame decode failures */ }
        )
      } catch (err) {
        console.error('Camera start failed:', err)
        if (!cancelled) {
          setError('Could not start the camera. Allow camera access in your browser and try again.')
          setMode('type')
        }
      }
    })()

    return () => {
      cancelled = true
      if (instance) {
        instance.stop().then(() => instance.clear()).catch(() => {})
        scannerRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  // Pick an image file and let html5-qrcode try to decode a QR from it.
  // Useful when the attendee texts you a screenshot of their ticket or
  // when the live camera can't get a clear lock.
  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow re-selecting the same file
    if (!file) return

    setError('')
    setSuccess('')
    setLookup(null)

    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (PNG, JPG, etc.)')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Image must be under 10 MB')
      return
    }

    setWorking(true)
    try {
      const mod = await import('html5-qrcode')
      const { Html5Qrcode } = mod
      // scanFile needs a DOM container even when not rendering — the
      // hidden div with id qr-file-region below provides it.
      const instance = new Html5Qrcode('qr-file-region')
      const decoded = await instance.scanFile(file, /* showImage */ false)
      try { await instance.clear() } catch {}
      // Pipe through the same handler the live scanner uses so the
      // cooldown / autoConfirm logic is consistent.
      await handleScannedCode(decoded)
    } catch (err) {
      console.error('File scan failed:', err)
      setError('No QR code detected in that image. Try a clearer photo or use the camera / type the code.')
    } finally {
      setWorking(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!authorized) return null

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <main id="main-content" className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Check-in</h1>
            <p className="text-gray-600 text-sm">Scan or enter the attendee&apos;s confirmation code.</p>
          </div>
          <Link href="/dashboard" className="text-sm text-primary hover:text-primary-600">
            ← Dashboard
          </Link>
        </div>

        {/* Mode toggle */}
        <div className="card p-2 mb-4 flex gap-1 flex-wrap">
          {[
            { id: 'type', label: 'Type code' },
            { id: 'camera', label: 'Scan camera' },
            { id: 'upload', label: 'Upload image' },
            { id: 'walkin', label: '+ Walk-in' }
          ].map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => { setMode(opt.id); setError(''); setSuccess('') }}
              className={`flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                mode === opt.id
                  ? opt.id === 'walkin' ? 'bg-blue-600 text-white' : 'bg-primary text-white'
                  : 'bg-transparent text-gray-700 hover:bg-gray-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Hidden DOM container that html5-qrcode's scanFile() requires.
            Stays in the tree across modes so the upload handler can find it. */}
        <div id="qr-file-region" className="hidden" />

        {/* Camera scanner */}
        {mode === 'camera' && (
          <div className="card p-6 mb-6">
            <div
              id="qr-reader-region"
              className="w-full max-w-sm mx-auto rounded-lg overflow-hidden bg-black"
              style={{ minHeight: 320 }}
            />
            <div className="flex items-center justify-between mt-4 text-sm">
              <label className="flex items-center gap-2 text-gray-700">
                <input
                  type="checkbox"
                  checked={autoConfirm}
                  onChange={(e) => setAutoConfirm(e.target.checked)}
                  className="rounded"
                />
                Auto-check-in on successful scan
              </label>
              <span className="text-xs text-gray-500">
                {autoConfirm ? 'Scans will check the attendee in immediately' : 'Scans will load the attendee for confirmation'}
              </span>
            </div>
          </div>
        )}

        {/* Image upload */}
        {mode === 'upload' && (
          <div className="card p-6 mb-6">
            <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-primary hover:bg-gray-50 transition-colors">
              <div className="text-center px-4">
                {working ? (
                  <p className="text-sm text-gray-600">Scanning image…</p>
                ) : (
                  <>
                    <svg className="w-10 h-10 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <p className="text-sm text-gray-700 font-medium">Pick a QR image</p>
                    <p className="text-xs text-gray-500 mt-1">PNG / JPG screenshot or photo of the attendee&apos;s ticket</p>
                  </>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelected}
                disabled={working}
                className="hidden"
              />
            </label>

            <div className="flex items-center justify-between mt-4 text-sm">
              <label className="flex items-center gap-2 text-gray-700">
                <input
                  type="checkbox"
                  checked={autoConfirm}
                  onChange={(e) => setAutoConfirm(e.target.checked)}
                  className="rounded"
                />
                Auto-check-in on successful scan
              </label>
              <span className="text-xs text-gray-500">
                {autoConfirm ? 'Will check in immediately when a code is read' : 'Will preview the attendee for confirmation'}
              </span>
            </div>
          </div>
        )}

        {/* Manual code entry */}
        {mode === 'type' && (
          <div className="card p-6 mb-6">
            <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Confirmation code"
                aria-label="Enter confirmation code"
                className="input flex-1 font-mono tracking-wider"
                autoFocus
                autoComplete="off"
              />
              <button
                type="submit"
                className="btn-primary"
                disabled={working || !code.trim()}
              >
                {working ? 'Looking up…' : 'Look up'}
              </button>
              {(lookup || error || success) && (
                <button
                  type="button"
                  onClick={reset}
                  className="btn-outline"
                  disabled={working}
                >
                  Clear
                </button>
              )}
            </form>
            <p className="text-xs text-gray-500 mt-2">
              Tip: switch to camera or upload an image above if the attendee has their QR ready.
            </p>
          </div>
        )}

        {/* Walk-in registration form */}
        {mode === 'walkin' && (
          <div className="card p-6 mb-6">
            <h2 className="text-base font-semibold text-gray-900 mb-1">Walk-in Registration</h2>
            <p className="text-sm text-gray-500 mb-4">Register a new attendee on-site. They will be checked in immediately.</p>

            {walkinResult?.ok && (
              <div role="status" aria-live="polite" className="mb-4 p-4 bg-green-50 border border-green-200 rounded-xl">
                <p className="text-sm font-semibold text-green-800">
                  ✓ Registered &amp; checked in: <strong>{walkinResult.data.attendee_name}</strong>
                </p>
                <p className="text-sm text-green-700 mt-1">
                  Confirmation code: <span className="font-mono font-bold">{walkinResult.data.confirmation_code}</span>
                </p>
              </div>
            )}
            {walkinResult?.ok === false && (
              <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl">
                <p className="text-sm text-red-800">{walkinResult.message}</p>
              </div>
            )}

            <form onSubmit={handleWalkin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Event</label>
                <select
                  value={walkinForm.event_id}
                  onChange={e => setWalkinForm(f => ({ ...f, event_id: e.target.value, ticket_type_id: '' }))}
                  required
                  className="input w-full"
                >
                  <option value="">Select an event…</option>
                  {walkinEvents.map(ev => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} — {new Date(ev.start_date).toLocaleDateString()}
                    </option>
                  ))}
                </select>
              </div>

              {walkinForm.event_id && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Ticket Type</label>
                  <select
                    value={walkinForm.ticket_type_id}
                    onChange={e => setWalkinForm(f => ({ ...f, ticket_type_id: e.target.value }))}
                    required
                    className="input w-full"
                  >
                    <option value="">Select ticket…</option>
                    {walkinTickets.map(tt => (
                      <option key={tt.id} value={tt.id}>
                        {tt.name} — {tt.price === 0 ? 'Free' : `$${Number(tt.price).toFixed(2)}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">First Name</label>
                  <input
                    type="text"
                    value={walkinForm.first_name}
                    onChange={e => setWalkinForm(f => ({ ...f, first_name: e.target.value }))}
                    className="input w-full"
                    placeholder="Jane"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
                  <input
                    type="text"
                    value={walkinForm.last_name}
                    onChange={e => setWalkinForm(f => ({ ...f, last_name: e.target.value }))}
                    className="input w-full"
                    placeholder="Smith"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email <span className="text-red-500">*</span></label>
                <input
                  type="email"
                  value={walkinForm.email}
                  onChange={e => setWalkinForm(f => ({ ...f, email: e.target.value }))}
                  required
                  className="input w-full"
                  placeholder="jane@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
                <input
                  type="text"
                  value={walkinForm.notes}
                  onChange={e => setWalkinForm(f => ({ ...f, notes: e.target.value }))}
                  className="input w-full"
                  placeholder="Dietary needs, special access, etc."
                />
              </div>

              <button
                type="submit"
                disabled={walkinWorking || !walkinForm.event_id || !walkinForm.ticket_type_id || !walkinForm.email}
                className="w-full py-3 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {walkinWorking ? 'Registering…' : 'Register & Check In'}
              </button>
            </form>
          </div>
        )}

        {/* Error / success banners */}
        {mode !== 'walkin' && error && (
          <div role="alert" aria-live="assertive" className="card p-4 mb-6 border-l-4 border-red-400 bg-red-50">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}
        {mode !== 'walkin' && success && (
          <div role="status" aria-live="polite" className="card p-4 mb-6 border-l-4 border-green-400 bg-green-50">
            <p className="text-sm text-green-800 font-medium">{success}</p>
          </div>
        )}

        {/* Lookup result */}
        {lookup && (
          <div className={`card p-6 ${lookup.attendee?.role === 'speaker' ? 'ring-2 ring-amber-400' : ''}`}>
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-semibold text-gray-900">
                    {attendeeName(lookup)}
                  </h2>
                  {lookup.attendee?.role === 'speaker' && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      🎤 SPEAKER
                    </span>
                  )}
                  {lookup.attendee?.role === 'organizer' && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-300">
                      ⭐ ORGANIZER
                    </span>
                  )}
                  {lookup.attendee?.role === 'staff' && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300">
                      STAFF
                    </span>
                  )}
                  {lookup.attendee?.role === 'volunteer' && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      VOLUNTEER
                    </span>
                  )}
                </div>
                {lookup.attendee?.email && (
                  <p className="text-sm text-gray-600 mt-0.5">{lookup.attendee.email}</p>
                )}
              </div>
              {lookup.checked_in_at ? (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                  Checked In
                </span>
              ) : lookup.status === 'cancelled' ? (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-red-100 text-red-800">
                  Cancelled
                </span>
              ) : (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800">
                  Ready
                </span>
              )}
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm mb-6">
              <div>
                <dt className="text-gray-500">Event</dt>
                <dd className="font-medium text-gray-900">{lookup.event?.title || '—'}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Starts</dt>
                <dd className="text-gray-900">
                  {lookup.event?.start_date ? new Date(lookup.event.start_date).toLocaleString() : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">Ticket</dt>
                <dd className="text-gray-900">
                  {lookup.ticket_type?.name || 'General Admission'} × {lookup.quantity || 1}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">Confirmation</dt>
                <dd className="font-mono text-gray-900">{lookup.confirmation_code}</dd>
              </div>
              {lookup.checked_in_at && (
                <div className="sm:col-span-2">
                  <dt className="text-gray-500">Checked in at</dt>
                  <dd className="text-gray-900">{new Date(lookup.checked_in_at).toLocaleString()}</dd>
                </div>
              )}
            </dl>

            {lookup.status !== 'cancelled' && (
              <div className="space-y-3">
                {!lookup.checked_in_at ? (
                  <button
                    onClick={() => doConfirm()}
                    disabled={working}
                    className="btn-primary w-full text-base py-3"
                  >
                    {working ? 'Checking in…' : '✓ Check In'}
                  </button>
                ) : (
                  <button
                    onClick={() => doConfirm()}
                    disabled={working}
                    className="w-full py-3 rounded-lg text-base font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
                  >
                    {working ? 'Checking in…' : '↻ Check In Again'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={reset}
                  disabled={working}
                  className="btn-outline w-full"
                >
                  Scan next attendee
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

function attendeeName(reg) {
  const first = reg?.attendee?.first_name || ''
  const last = reg?.attendee?.last_name || ''
  const full = `${first} ${last}`.trim()
  return full || reg?.attendee?.email || 'Attendee'
}
