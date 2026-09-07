-- Event sessions (schedule / agenda items)
CREATE TABLE IF NOT EXISTS event_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
  description TEXT,
  session_type TEXT DEFAULT 'talk' CHECK (session_type IN ('talk','workshop','panel','break','keynote','other')),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  location TEXT,
  capacity INT CHECK (capacity > 0),
  speaker_ids UUID[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

ALTER TABLE event_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read sessions for published events"
  ON event_sessions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM events WHERE id = event_id AND status = 'published'
    )
  );

CREATE POLICY "Organizers/admins manage sessions"
  ON event_sessions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM events e
      JOIN user_profiles p ON p.id = auth.uid()
      WHERE e.id = event_id
        AND (e.created_by = auth.uid() OR p.role IN ('admin','super_admin'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM events e
      JOIN user_profiles p ON p.id = auth.uid()
      WHERE e.id = event_id
        AND (e.created_by = auth.uid() OR p.role IN ('admin','super_admin'))
    )
  );

CREATE INDEX IF NOT EXISTS idx_event_sessions_event_id ON event_sessions (event_id, starts_at);

-- Per-session attendance log
CREATE TABLE IF NOT EXISTS session_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES event_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checked_in_by UUID REFERENCES auth.users(id),
  UNIQUE (session_id, user_id)
);

ALTER TABLE session_attendance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own session attendance"
  ON session_attendance FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Staff/organizers manage session attendance"
  ON session_attendance FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid()
        AND role IN ('staff','organizer','admin','super_admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid()
        AND role IN ('staff','organizer','admin','super_admin')
    )
  );

CREATE INDEX IF NOT EXISTS idx_session_attendance_session_id ON session_attendance (session_id);
