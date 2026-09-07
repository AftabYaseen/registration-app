import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

const BUCKET = 'speaker-uploads'
const MAX_MB = 50

// GET /api/speaker/uploads?event_id=<uuid>
// Returns signed download URLs for all files the speaker has uploaded
export async function GET(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['speaker','organizer','admin','super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const eventId = searchParams.get('event_id')
    const prefix = eventId ? `${user.id}/${eventId}/` : `${user.id}/`

    const { data: files, error } = await adminClient.storage
      .from(BUCKET)
      .list(prefix, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })

    if (error) {
      if (error.message?.includes('not found') || error.message?.includes('does not exist')) {
        return Response.json({ files: [] })
      }
      return Response.json({ error: error.message }, { status: 500 })
    }

    const withUrls = await Promise.all((files || []).filter(f => f.name !== '.emptyFolderPlaceholder').map(async f => {
      const path = `${prefix}${f.name}`
      const { data: signed } = await adminClient.storage
        .from(BUCKET)
        .createSignedUrl(path, 3600)
      return {
        name: f.name,
        path,
        size: f.metadata?.size ?? 0,
        created_at: f.created_at,
        signedUrl: signed?.signedUrl ?? null,
      }
    }))

    return Response.json({ files: withUrls })
  } catch (err) {
    console.error('Speaker uploads GET error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/speaker/uploads  (multipart/form-data: file, event_id?)
export async function POST(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['speaker','organizer','admin','super_admin'].includes(profile.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const formData = await request.formData()
    const file = formData.get('file')
    const eventId = formData.get('event_id') || 'general'

    if (!file || typeof file === 'string') {
      return Response.json({ error: 'No file provided' }, { status: 400 })
    }

    if (file.size > MAX_MB * 1024 * 1024) {
      return Response.json({ error: `File exceeds ${MAX_MB}MB limit` }, { status: 413 })
    }

    // Ensure bucket exists (idempotent)
    await adminClient.storage.getBucket(BUCKET).catch(async () => {
      await fetch('/api/storage/speaker-init', { method: 'POST' })
    })

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const timestamp = Date.now()
    const path = `${user.id}/${eventId}/${timestamp}_${safeName}`

    const arrayBuffer = await file.arrayBuffer()
    const { error } = await adminClient.storage
      .from(BUCKET)
      .upload(path, arrayBuffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      })

    if (error) return Response.json({ error: error.message }, { status: 500 })

    const { data: signed } = await adminClient.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600)

    return Response.json({
      file: { name: file.name, path, size: file.size, signedUrl: signed?.signedUrl ?? null }
    }, { status: 201 })
  } catch (err) {
    console.error('Speaker uploads POST error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/speaker/uploads?path=<storage-path>
export async function DELETE(request) {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const path = searchParams.get('path')
    if (!path) return Response.json({ error: 'path required' }, { status: 400 })

    // Only allow deletion of own files (path must start with user.id/)
    if (!path.startsWith(`${user.id}/`)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const adminClient = createAdminClient()
    const { error } = await adminClient.storage.from(BUCKET).remove([path])
    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ deleted: true })
  } catch (err) {
    console.error('Speaker uploads DELETE error:', err)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
