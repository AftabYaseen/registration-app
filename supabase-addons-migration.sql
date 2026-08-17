-- Add-ons feature migration
-- Run this in your Supabase SQL editor

CREATE TABLE IF NOT EXISTS event_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0,
  quantity_available INTEGER,
  quantity_sold INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS event_addons_event_id_idx ON event_addons (event_id);

CREATE TABLE IF NOT EXISTS registration_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  addon_id UUID NOT NULL REFERENCES event_addons(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price DECIMAL(10, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (registration_id, addon_id)
);

CREATE INDEX IF NOT EXISTS registration_addons_reg_idx ON registration_addons (registration_id);

-- RLS policies
ALTER TABLE event_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE registration_addons ENABLE ROW LEVEL SECURITY;

-- Everyone can read event add-ons (for the registration form)
CREATE POLICY "event_addons_read_all" ON event_addons
  FOR SELECT USING (true);

-- Only event owners and admins can manage add-ons (via service role in API)
CREATE POLICY "event_addons_service_role" ON event_addons
  FOR ALL USING (auth.role() = 'service_role');

-- Registration add-ons visible to the registration owner and admins
CREATE POLICY "registration_addons_read_own" ON registration_addons
  FOR SELECT USING (
    registration_id IN (
      SELECT id FROM registrations WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "registration_addons_service_role" ON registration_addons
  FOR ALL USING (auth.role() = 'service_role');
