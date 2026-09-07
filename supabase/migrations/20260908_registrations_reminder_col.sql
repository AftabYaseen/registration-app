-- Add reminder_sent_at to registrations so the cron job can stamp it
-- and avoid sending duplicate 24h reminders.
-- Run this in Supabase > SQL Editor

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;
