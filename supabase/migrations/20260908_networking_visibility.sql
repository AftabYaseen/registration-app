-- Allow attendees to opt into the networking directory
-- Run this in Supabase > SQL Editor

ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS networking_visible BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS networking_bio TEXT;
