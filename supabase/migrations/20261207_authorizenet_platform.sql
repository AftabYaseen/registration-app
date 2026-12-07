-- Platform Authorize.net ledger, Accept Hosted checkouts, and app-driven renewals.
-- Apply only after 20261207_authorizenet_enums.sql has committed.
-- Do not apply this to production until it has been reviewed.

-- Stored card for plan renewals. Null billing_source keeps existing free/trialing
-- organizations off the renewal job. Per-organizer API keys are no longer read at checkout.
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS billing_source text,
  ADD COLUMN IF NOT EXISTS anet_customer_profile_id text,
  ADD COLUMN IF NOT EXISTS anet_payment_profile_id text,
  ADD COLUMN IF NOT EXISTS card_last4 text,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS past_due_since timestamptz;

COMMENT ON COLUMN organizations.billing_source IS
  'authorize_net after a plan card is stored. Null means the renewal job must not charge this organization.';

-- Plan, slot, test, void, and refund rows have no registration.
ALTER TABLE payments
  ALTER COLUMN registration_id DROP NOT NULL;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invoice_number text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS kind text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_kind_check;
ALTER TABLE payments ADD CONSTRAINT payments_kind_check
  CHECK (kind IS NULL OR kind IN ('ticket', 'plan', 'slot', 'renewal', 'test', 'void', 'refund'));

-- One ledger row per Authorize.net transaction id. Nulls stay allowed for older rows.
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_processor_transaction_id_key;
ALTER TABLE payments ADD CONSTRAINT payments_processor_transaction_id_key UNIQUE (processor_transaction_id);

CREATE INDEX IF NOT EXISTS payments_invoice_number_idx
  ON payments (invoice_number)
  WHERE invoice_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS payments_organization_id_idx
  ON payments (organization_id)
  WHERE organization_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS payment_checkouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL CHECK (purpose IN ('ticket', 'plan', 'slot', 'test')),
  invoice_number text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  description text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolving', 'captured', 'voided', 'failed', 'expired')),
  registration_ids uuid[] NOT NULL DEFAULT '{}',
  organization_id uuid REFERENCES organizations (id) ON DELETE SET NULL,
  user_id uuid,
  plan_id text,
  anet_trans_id text,
  outcome text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_checkouts_invoice_number_uidx
  ON payment_checkouts (invoice_number);

CREATE INDEX IF NOT EXISTS payment_checkouts_open_idx
  ON payment_checkouts (created_at)
  WHERE status IN ('pending', 'resolving');

CREATE TABLE IF NOT EXISTS plan_renewal_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  period_end timestamptz NOT NULL,
  attempt_day integer NOT NULL,
  invoice_number text NOT NULL,
  amount_cents integer NOT NULL,
  plan_id text NOT NULL,
  slot_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'declined', 'unknown', 'not_charged', 'held')),
  anet_trans_id text,
  response_text text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (organization_id, period_end, attempt_day),
  UNIQUE (invoice_number)
);

CREATE INDEX IF NOT EXISTS plan_renewal_attempts_open_idx
  ON plan_renewal_attempts (status)
  WHERE status IN ('pending', 'unknown', 'held');

CREATE TABLE IF NOT EXISTS payment_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  amount_cents integer NOT NULL DEFAULT 100 CHECK (amount_cents = 100),
  invoice_number text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'held', 'error', 'voided')),
  authnet_transaction_id text,
  response_code text,
  response_message text,
  transaction_status text,
  voided_at timestamptz,
  checkout_id uuid REFERENCES payment_checkouts (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_tests_invoice_uidx
  ON payment_tests (invoice_number);

CREATE INDEX IF NOT EXISTS payment_tests_admin_created_idx
  ON payment_tests (admin_id, created_at DESC);

ALTER TABLE payment_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_renewal_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_tests ENABLE ROW LEVEL SECURITY;

-- No policies: the service role bypasses RLS. The Data API cannot read these tables.
-- The existing payments SELECT policy only matches rows tied to the attendee's registration.
