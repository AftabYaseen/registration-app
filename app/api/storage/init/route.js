import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// POST /api/storage/init
//
// Idempotently ensures the public 'event-images' bucket exists.
// Lets us spare users the manual SQL setup — the ImageUpload
// component calls this when an upload fails with 'Bucket not found'
// and then retries the upload. Safe to call on every page load too.
//
// Note: storage RLS policies still need to be created via SQL if
// you want to restrict who can upload. The default behaviour with
// just a public bucket is: anyone authenticated can upload to it,
// public read, no per-user folder restriction.
export async function POST() {
  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const adminClient = createAdminClient()

    // Check if bucket already exists
    const { data: existing } = await adminClient.storage.getBucket('event-images')
    if (existing) {
      return Response.json({ ok: true, created: false })
    }

    // Create it. public=true makes objects readable without auth (we
    // serve image URLs from these). Size + MIME limits are enforced
    // server-side by Supabase Storage.
    const { error: createError } = await adminClient.storage.createBucket('event-images', {
      public: true,
      fileSizeLimit: 5 * 1024 * 1024,
      allowedMimeTypes: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
    })

    if (createError) {
      console.error('Storage init error:', createError)
      return Response.json({ error: createError.message }, { status: 500 })
    }

    return Response.json({ ok: true, created: true })
  } catch (err) {
    console.error('Storage init exception:', err)
    return Response.json({ error: err?.message || 'Internal server error' }, { status: 500 })
  }
}
