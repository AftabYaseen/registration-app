'use client'

import { useState, useEffect } from 'react'
import DashboardLayout from './DashboardLayout'
import Link from 'next/link'

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function VolunteerDashboard({ user, profile }) {
  const [duties, setDuties] = useState([])
  const [shifts, setShifts] = useState([])
  const [resources, setResources] = useState([])
  const [claimingId, setClaimingId] = useState(null)
  const [loading, setLoading] = useState(true)

  const navigation = [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Browse Events', href: '/browse' },
    { label: 'Volunteer Portal', href: '/staff' },
    { label: 'Check-in', href: '/checkin' },
  ]

  async function loadShifts() {
    const res = await fetch('/api/staff/shifts', { credentials: 'include' })
    if (res.ok) {
      const { shifts: data } = await res.json()
      setShifts(data || [])
    }
  }

  async function handleClaim(shiftId) {
    setClaimingId(shiftId)
    await fetch('/api/staff/shifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ shift_id: shiftId }),
    })
    await loadShifts()
    setClaimingId(null)
  }

  async function handleUnclaim(shiftId) {
    setClaimingId(shiftId)
    await fetch(`/api/staff/shifts?shift_id=${shiftId}`, { method: 'DELETE', credentials: 'include' })
    await loadShifts()
    setClaimingId(null)
  }

  useEffect(() => {
    async function load() {
      const [dutiesRes, shiftsRes, resourcesRes] = await Promise.all([
        fetch('/api/staff/duties', { credentials: 'include' }),
        fetch('/api/staff/shifts', { credentials: 'include' }),
        fetch('/api/staff/resources', { credentials: 'include' }),
      ])
      if (dutiesRes.ok) setDuties((await dutiesRes.json()).duties || [])
      if (shiftsRes.ok) setShifts((await shiftsRes.json()).shifts || [])
      if (resourcesRes.ok) setResources((await resourcesRes.json()).resources || [])
      setLoading(false)
    }
    Promise.resolve().then(() => load())
  }, [])

  const myShifts = shifts.filter(s => s.my_claim)
  const openShifts = shifts.filter(s => !s.my_claim && !s.is_full)
  const fullShifts = shifts.filter(s => !s.my_claim && s.is_full)

  return (
    <DashboardLayout user={user} profile={profile} navigation={navigation}>
      <div className="space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome back, {profile?.first_name || 'Volunteer'}!
          </h1>
          <p className="text-gray-500 text-sm mt-1">Your volunteer hub — shifts, duties, and resources all in one place.</p>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'My Shifts', value: myShifts.length, color: 'bg-green-50 text-green-700 border-green-200' },
            { label: 'Open Shifts', value: openShifts.length, color: 'bg-blue-50 text-blue-700 border-blue-200' },
            { label: 'Duties Assigned', value: duties.length, color: 'bg-purple-50 text-purple-700 border-purple-200' },
            { label: 'Resources', value: resources.length, color: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
          ].map(s => (
            <div key={s.label} className={`rounded-xl border p-4 ${s.color}`}>
              <p className="text-2xl font-bold font-mono">{loading ? '…' : s.value}</p>
              <p className="text-xs font-semibold mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* My signed-up shifts */}
        {myShifts.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-gray-900 mb-3">My Signed-Up Shifts</h2>
            <div className="space-y-2">
              {myShifts.map(shift => (
                <div key={shift.id} className="bg-white border border-primary/30 rounded-xl p-4 flex items-start gap-4 shadow-sm">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 text-sm">{shift.shift_name}</p>
                    {shift.events?.title && <p className="text-xs text-gray-400">{shift.events.title}</p>}
                    <div className="flex flex-wrap gap-x-3 text-xs text-gray-500 mt-1">
                      {shift.shift_start && <span>🕐 {fmtDate(shift.shift_start)}</span>}
                      {shift.location && <span>📍 {shift.location}</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => handleUnclaim(shift.id)}
                    disabled={claimingId === shift.id}
                    className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {claimingId === shift.id ? '…' : 'Withdraw'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Open shifts to sign up for */}
        {openShifts.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-gray-900 mb-3">Available Shifts — Sign Up</h2>
            <div className="space-y-2">
              {openShifts.map(shift => (
                <div key={shift.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-4 shadow-sm">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <p className="font-semibold text-gray-900 text-sm">{shift.shift_name}</p>
                      {shift.events?.title && <span className="text-xs text-gray-400">{shift.events.title}</span>}
                      <span className="text-xs text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200">
                        {shift.claimed_count}/{shift.max_volunteers} filled
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 text-xs text-gray-500">
                      {shift.shift_start && <span>🕐 {fmtDate(shift.shift_start)}</span>}
                      {shift.location && <span>📍 {shift.location}</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => handleClaim(shift.id)}
                    disabled={claimingId === shift.id}
                    className="text-xs px-3 py-1.5 bg-primary text-white font-semibold rounded-lg hover:bg-primary-600 disabled:opacity-50"
                  >
                    {claimingId === shift.id ? '…' : 'Sign Up'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Assigned duties from organizers */}
        {duties.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-gray-900 mb-3">Your Assigned Duties</h2>
            <div className="space-y-2">
              {duties.map(d => (
                <div key={d.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                  <p className="font-semibold text-gray-900 text-sm">{d.duty_name}</p>
                  {d.event && <p className="text-xs text-gray-400 mt-0.5">{d.event.title}</p>}
                  <div className="flex flex-wrap gap-x-4 text-xs text-gray-500 mt-1.5">
                    {d.shift_start && <span>🕐 {fmtDate(d.shift_start)}{d.shift_end && ` → ${fmtDate(d.shift_end)}`}</span>}
                    {d.location && <span>📍 {d.location}</span>}
                    {d.notes && <span className="italic text-gray-400">{d.notes}</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Training resources */}
        {resources.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-gray-900 mb-3">Training & Resources</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {resources.map(r => {
                const icons = { document: '📄', video: '🎬', link: '🔗', note: '📝', policy: '📋', schedule: '📅' }
                return (
                  <div key={r.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3 shadow-sm">
                    <span className="text-lg flex-shrink-0">{icons[r.resource_type] || '📄'}</span>
                    <div className="flex-1 min-w-0">
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:underline">
                          {r.title}
                        </a>
                      ) : (
                        <p className="text-sm font-medium text-gray-900">{r.title}</p>
                      )}
                      {r.description && <p className="text-xs text-gray-500 mt-0.5">{r.description}</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Empty state */}
        {!loading && myShifts.length === 0 && openShifts.length === 0 && duties.length === 0 && resources.length === 0 && (
          <div className="bg-white border border-gray-200 rounded-xl p-12 text-center shadow-sm">
            <div className="w-16 h-16 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
              <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-5.13a4 4 0 11-8 0 4 4 0 018 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No volunteer assignments yet</h3>
            <p className="text-gray-500 text-sm mb-4">You&apos;ll see open shifts and assigned duties here once organizers post them.</p>
            <Link href="/browse" className="inline-block px-4 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-600">
              Browse Events
            </Link>
          </div>
        )}

        {/* Quick links */}
        <section>
          <h2 className="text-base font-semibold text-gray-900 mb-3">Quick Links</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { href: '/staff', label: 'Full Volunteer Portal', icon: '🙋' },
              { href: '/checkin', label: 'Event Check-in', icon: '✅' },
              { href: '/browse', label: 'Browse Events', icon: '🔍' },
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
