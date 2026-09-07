-- Staff duty assignments: organizers assign named roles/shifts to staff users
CREATE TABLE IF NOT EXISTS staff_duties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  duty_name TEXT NOT NULL CHECK (char_length(duty_name) BETWEEN 1 AND 200),
  shift_start TIMESTAMPTZ,
  shift_end TIMESTAMPTZ,
  location TEXT,
  notes TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id, duty_name)
);

ALTER TABLE staff_duties ENABLE ROW LEVEL SECURITY;

-- Organizers/admins can manage duties; staff can read their own
CREATE POLICY "Admins and organizers manage staff duties"
  ON staff_duties FOR ALL
  USING (
    auth.uid() = created_by
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid()
        AND role IN ('admin', 'super_admin')
    )
  )
  WITH CHECK (
    auth.uid() = created_by
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid()
        AND role IN ('admin', 'super_admin')
    )
  );

CREATE POLICY "Staff read their own duties"
  ON staff_duties FOR SELECT
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_staff_duties_event_id ON staff_duties (event_id);
CREATE INDEX IF NOT EXISTS idx_staff_duties_user_id ON staff_duties (user_id);
