-- Authorize.net support migration
-- Run this in your Supabase SQL editor before using Authorize.net

-- Add payment processor columns to organizations table
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS payment_processor TEXT DEFAULT 'stripe',
  ADD COLUMN IF NOT EXISTS authnet_api_login_id TEXT,
  ADD COLUMN IF NOT EXISTS authnet_transaction_key TEXT;

-- Add Authorize.net tracking columns to registrations table
ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS authnet_invoice_num TEXT,
  ADD COLUMN IF NOT EXISTS authnet_payment_token TEXT;

-- Index for fast lookup in POST webhook (Silent Post)
CREATE INDEX IF NOT EXISTS registrations_authnet_invoice_num_idx
  ON registrations (authnet_invoice_num);
