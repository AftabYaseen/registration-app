-- Migration: add reminder tracking to registrations
-- Run once in Supabase SQL editor.

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;

-- Index so the cron query (WHERE reminder_sent_at IS NULL AND event start ~24h away)
-- doesn't scan the whole table.
CREATE INDEX IF NOT EXISTS idx_registrations_reminder
  ON registrations (reminder_sent_at)
  WHERE reminder_sent_at IS NULL;
