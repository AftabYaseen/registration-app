-- Custom registration form fields defined per event
CREATE TABLE IF NOT EXISTS event_custom_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL CHECK (field_key ~ '^[a-z][a-z0-9_]{0,49}$'),
  label TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 200),
  field_type TEXT NOT NULL CHECK (field_type IN ('text','textarea','select','multiselect','checkbox','number','date','email','phone')),
  placeholder TEXT,
  options JSONB,            -- array of strings for select/multiselect
  required BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  applies_to_ticket_types UUID[],  -- null = all ticket types
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, field_key)
);

ALTER TABLE event_custom_fields ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads fields for published events"
  ON event_custom_fields FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND status = 'published')
  );

CREATE POLICY "Organizers manage custom fields"
  ON event_custom_fields FOR ALL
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

CREATE INDEX IF NOT EXISTS idx_event_custom_fields_event_id ON event_custom_fields (event_id, sort_order);

-- Responses stored as JSONB per registration
ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS custom_field_responses JSONB DEFAULT '{}'::JSONB;
