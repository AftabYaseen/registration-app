import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

// POST /api/storage/speaker-init
// Idempotently creates the speaker-uploads bucket (private, per-speaker paths).
export async function POST() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()
    const { data: existing } = await adminClient.storage.getBucket('speaker-uploads')
    if (existing) return Response.json({ ok: true, created: false })

    const { error } = await adminClient.storage.createBucket('speaker-uploads', {
      public: false,
      fileSizeLimit: 50 * 1024 * 1024,
      allowedMimeTypes: [
        'application/pdf',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/png', 'image/jpeg', 'image/webp',
        'video/mp4', 'video/webm',
        'text/plain',
      ]
    })

    if (error) return Response.json({ error: error.message }, { status: 500 })
    return Response.json({ ok: true, created: true })
  } catch (err) {
    console.error('Speaker storage init error:', err)
    return Response.json({ error: err?.message || 'Internal server error' }, { status: 500 })
  }
}
