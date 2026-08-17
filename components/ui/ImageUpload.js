'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

// Drop-in image uploader. Pushes the file to Supabase Storage and
// calls onChange(publicUrl) when done. Falls back to a paste-URL box
// so the field still works if the storage bucket isn't configured yet.
export default function ImageUpload({
  bucket = 'event-images',
  folder = 'events',
  value,
  onChange,
  label = 'Image',
  placeholder = 'Click to upload an image',
  maxBytes = 5 * 1024 * 1024
}) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setError('')
    if (!file.type.startsWith('image/')) {
      setError('Only image files are allowed')
      return
    }
    if (file.size > maxBytes) {
      setError(`Image must be under ${Math.round(maxBytes / (1024 * 1024))} MB`)
      return
    }

    setUploading(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setError('Please sign in again to upload')
        return
      }

      const ext = (file.name.split('.').pop() || 'png').toLowerCase()
      const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const path = `${folder}/${user.id}/${filename}`

      const tryUpload = async () => {
        return supabase.storage
          .from(bucket)
          .upload(path, file, { cacheControl: '3600', upsert: false })
      }

      let { error: uploadError } = await tryUpload()

      // If the bucket doesn't exist yet, ask the server to create it
      // (requires service-role) and retry the upload once.
      if (uploadError && /bucket.*(not found|does not exist)/i.test(uploadError.message || '')) {
        const initRes = await fetch('/api/storage/init', { method: 'POST', credentials: 'include' })
        if (initRes.ok) {
          ;({ error: uploadError } = await tryUpload())
        } else {
          const body = await initRes.json().catch(() => ({}))
          setError(`Storage setup failed: ${body.error || 'unknown error'}`)
          return
        }
      }

      if (uploadError) {
        // Other causes: RLS blocks, file too big, MIME rejected.
        // Surface the real message so the user can fix it.
        setError(uploadError.message || 'Upload failed')
        return
      }

      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path)
      onChange?.(urlData.publicUrl)
    } catch (err) {
      console.error('Image upload failed:', err)
      setError(err?.message || 'Upload failed')
    } finally {
      setUploading(false)
      // Reset the input so re-selecting the same file fires onChange again
      e.target.value = ''
    }
  }

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>

      {value ? (
        <div className="space-y-2">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Uploaded preview"
              className="w-full h-48 object-cover rounded-lg border border-gray-200 bg-gray-50"
              onError={(e) => { e.currentTarget.style.opacity = '0.4' }}
            />
            <button
              type="button"
              onClick={() => onChange?.('')}
              className="absolute top-2 right-2 bg-white/95 hover:bg-white text-gray-700 rounded-md px-3 py-1 text-xs font-medium shadow"
            >
              Remove
            </button>
          </div>
          <p className="text-xs text-gray-500 truncate" title={value}>{value}</p>
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-primary hover:bg-gray-50 transition-colors">
          <div className="text-center px-4">
            {uploading ? (
              <p className="text-sm text-gray-600">Uploading…</p>
            ) : (
              <>
                <svg className="w-8 h-8 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <p className="text-sm text-gray-600">{placeholder}</p>
                <p className="text-xs text-gray-400 mt-1">PNG, JPG, WEBP · up to {Math.round(maxBytes / (1024 * 1024))} MB</p>
              </>
            )}
          </div>
          <input
            type="file"
            accept="image/*"
            onChange={handleFile}
            disabled={uploading}
            className="hidden"
          />
        </label>
      )}

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      {/* Paste-URL fallback so URLs still work if the bucket isn't set up */}
      <details className="mt-2">
        <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-700 select-none">
          Or paste a URL instead
        </summary>
        <input
          type="url"
          value={value || ''}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder="https://..."
          className="input text-sm mt-2"
        />
      </details>
    </div>
  )
}
