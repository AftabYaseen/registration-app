-- Event surveys / post-event feedback
-- Run this in Supabase > SQL Editor

CREATE TABLE IF NOT EXISTS event_surveys (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id       UUID        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id        UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  overall_rating INT         NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  enjoyed        TEXT,
  improve        TEXT,
  attend_again   BOOLEAN,
  submitted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

ALTER TABLE event_surveys ENABLE ROW LEVEL SECURITY;

-- Attendees can insert / update their own response
CREATE POLICY "Users can upsert own survey"
  ON event_surveys
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Admins and organizers read via service role (API routes use admin client)
-- No additional RLS policies needed for reads since the API routes use the service role key.

-- Index for fast per-event lookups
CREATE INDEX IF NOT EXISTS idx_event_surveys_event_id ON event_surveys (event_id);
