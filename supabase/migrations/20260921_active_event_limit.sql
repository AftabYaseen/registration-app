-- Add active event slot tracking to organizations
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS max_active_events INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS purchased_event_slots INT NOT NULL DEFAULT 0;

-- Existing orgs on a paid plan get their slots based on their current plan tier
UPDATE organizations
SET max_active_events =
  CASE subscription_plan
    WHEN 'starter'      THEN 1
    WHEN 'growth'       THEN 3
    WHEN 'professional' THEN 10
    WHEN 'expanded'     THEN 25
    WHEN 'custom'       THEN 999
    ELSE 1
  END
WHERE max_active_events = 1;
