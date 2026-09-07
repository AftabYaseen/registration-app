-- Staff training & resource materials per event
CREATE TABLE IF NOT EXISTS event_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description TEXT,
  url TEXT,
  resource_type TEXT NOT NULL DEFAULT 'document'
    CHECK (resource_type IN ('document','video','link','note','policy','schedule')),
  visible_to TEXT[] NOT NULL DEFAULT ARRAY['staff','volunteer'],
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE event_resources ENABLE ROW LEVEL SECURITY;

-- Organizers/admins manage resources for their events
CREATE POLICY "organizers_manage_resources" ON event_resources
  FOR ALL USING (
    auth.uid() = created_by
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role IN ('admin','super_admin')
    )
  );

-- Staff/volunteers read resources assigned to their role
CREATE POLICY "staff_read_resources" ON event_resources
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role = ANY(event_resources.visible_to)
    )
  );
