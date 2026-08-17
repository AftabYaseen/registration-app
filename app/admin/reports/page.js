'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getCurrentUser, getUserProfile } from '@/lib/auth'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend
} from 'recharts'

export default function AdminReportsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    (async () => {
      try {
        const user = await getCurrentUser()
        if (!user) {
          router.push('/login?redirectTo=/admin/reports')
          return
        }
        const profile = await getUserProfile(user.id)
        if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
          router.push('/unauthorized')
          return
        }

        const res = await fetch('/api/admin/reports', { credentials: 'include' })
        const body = await res.json()
        if (!res.ok) {
          setError(body.error || 'Could not load reports')
          return
        }
        setData(body)
      } catch (err) {
        console.error(err)
        setError('Could not load reports.')
      } finally {
        setLoading(false)
      }
    })()
  }, [router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-yellow-50">
        <div className="card p-8 text-center max-w-md">
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Reports unavailable</h1>
          <p className="text-gray-600 mb-6">{error}</p>
          <Link href="/dashboard" className="btn-primary">Back to Dashboard</Link>
        </div>
      </div>
    )
  }

  const { kpis, registrationsOverTime, topByRegistrations, topByRevenue, checkInByEvent } = data

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Reports & Analytics</h1>
            <p className="text-gray-600 text-sm">
              Snapshot as of {new Date(data.generatedAt).toLocaleString()}
            </p>
          </div>
          <Link href="/dashboard" className="text-sm text-primary hover:text-primary-600">
            ← Dashboard
          </Link>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <KpiCard label="Total Events" value={kpis.totalEvents} />
          <KpiCard label="Active Events" value={kpis.activeEvents} hint="published / registration open" />
          <KpiCard label="Total Registrations" value={kpis.totalRegistrations} hint="excludes cancelled" />
          <KpiCard label="Total Revenue" value={formatCurrency(kpis.totalRevenue)} />
          <KpiCard label="Upcoming Events" value={kpis.upcomingEvents} />
          <KpiCard label="Checked In" value={kpis.checkedInCount} />
          <KpiCard label="Check-in Rate" value={`${kpis.checkInRate}%`} hint="checked in / registered" />
        </div>

        {/* Registrations over time chart */}
        <div className="card p-6 mb-8">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Registrations — Last 30 days</h2>
            <p className="text-sm text-gray-600">Daily new registrations (excludes cancelled).</p>
          </div>
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={registrationsOverTime} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(d) => d.slice(5)}
                  fontSize={12}
                  stroke="#6b7280"
                />
                <YAxis allowDecimals={false} fontSize={12} stroke="#6b7280" />
                <Tooltip
                  labelFormatter={(d) => new Date(d).toLocaleDateString()}
                  formatter={(value, key) => [value, key === 'count' ? 'Registrations' : 'Revenue']}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="count"
                  name="Registrations"
                  stroke="#0EA5E9"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top events */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* By revenue */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Top Events by Revenue</h2>
            {topByRevenue.length === 0 ? (
              <EmptyHint>No revenue data yet.</EmptyHint>
            ) : (
              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topByRevenue.slice(0, 5)} layout="vertical" margin={{ left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis type="number" fontSize={12} stroke="#6b7280" />
                    <YAxis
                      type="category"
                      dataKey="title"
                      width={120}
                      fontSize={12}
                      stroke="#6b7280"
                      tickFormatter={truncate}
                    />
                    <Tooltip formatter={(v) => formatCurrency(v)} />
                    <Bar dataKey="revenue" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* By registrations */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Top Events by Registrations</h2>
            {topByRegistrations.length === 0 ? (
              <EmptyHint>No registrations yet.</EmptyHint>
            ) : (
              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topByRegistrations.slice(0, 5)} layout="vertical" margin={{ left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis type="number" fontSize={12} stroke="#6b7280" allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="title"
                      width={120}
                      fontSize={12}
                      stroke="#6b7280"
                      tickFormatter={truncate}
                    />
                    <Tooltip />
                    <Bar dataKey="registrations" fill="#0EA5E9" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Check-in rate table */}
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Check-in Rate by Event</h2>
          {checkInByEvent.length === 0 ? (
            <EmptyHint>No registrations to compare yet.</EmptyHint>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th className="py-2 pr-4 font-medium">Event</th>
                    <th className="py-2 px-4 font-medium text-right">Registered</th>
                    <th className="py-2 px-4 font-medium text-right">Checked In</th>
                    <th className="py-2 pl-4 font-medium text-right">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {checkInByEvent.map((e) => (
                    <tr key={e.id} className="border-b border-gray-100">
                      <td className="py-2 pr-4">
                        <Link
                          href={`/events/${e.id}`}
                          className="text-gray-900 hover:text-primary"
                        >
                          {e.title}
                        </Link>
                      </td>
                      <td className="py-2 px-4 text-right tabular-nums">{e.registrations}</td>
                      <td className="py-2 px-4 text-right tabular-nums">{e.checkedIn}</td>
                      <td className="py-2 pl-4 text-right tabular-nums font-medium">
                        {e.rate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function KpiCard({ label, value, hint }) {
  return (
    <div className="card p-5">
      <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  )
}

function EmptyHint({ children }) {
  return (
    <div className="text-sm text-gray-500 py-8 text-center">{children}</div>
  )
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0)
}

function truncate(s) {
  if (!s) return ''
  return s.length > 18 ? `${s.slice(0, 18)}…` : s
}
