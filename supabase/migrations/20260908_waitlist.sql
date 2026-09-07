-- Event waitlist: attendees join when a ticket type is sold out.
-- Run this in Supabase > SQL Editor

CREATE TABLE IF NOT EXISTS event_waitlist (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        UUID        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  ticket_type_id  UUID        REFERENCES ticket_types(id) ON DELETE SET NULL,
  user_id         UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quantity        INT         NOT NULL DEFAULT 1 CHECK (quantity > 0),
  status          TEXT        NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'notified', 'converted', 'expired')),
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  notified_at     TIMESTAMPTZ,
  UNIQUE (event_id, ticket_type_id, user_id)
);

ALTER TABLE event_waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own waitlist entries"
  ON event_waitlist FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_event_waitlist_event_id ON event_waitlist (event_id, status);
