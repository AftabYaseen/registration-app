import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: sessions, error } = await supabase
    .from('event_sessions')
    .select('id, title, description, session_type, starts_at, ends_at, location, capacity, event_id, events(id, title, start_date)')
    .contains('speaker_ids', [user.id])
    .order('starts_at', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const mapped = (sessions || []).map(s => ({
    ...s,
    session_start: s.starts_at,
    session_end: s.ends_at,
    status: 'confirmed',
  }))

  return NextResponse.json({ sessions: mapped })
}
