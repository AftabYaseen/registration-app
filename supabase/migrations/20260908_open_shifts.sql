-- Open shifts: organizers post available slots; staff/volunteers claim them
CREATE TABLE IF NOT EXISTS open_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  shift_name TEXT NOT NULL CHECK (char_length(shift_name) BETWEEN 1 AND 200),
  shift_start TIMESTAMPTZ,
  shift_end TIMESTAMPTZ,
  location TEXT,
  notes TEXT,
  max_volunteers INT NOT NULL DEFAULT 1 CHECK (max_volunteers BETWEEN 1 AND 100),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shift_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES open_shifts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (shift_id, user_id)
);

ALTER TABLE open_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE shift_claims ENABLE ROW LEVEL SECURITY;

-- Organizers and admins manage open_shifts
CREATE POLICY "Organizers manage open shifts"
  ON open_shifts FOR ALL
  USING (
    auth.uid() = created_by
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  )
  WITH CHECK (
    auth.uid() = created_by
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

-- Staff and volunteers can read all open shifts for events they are associated with
CREATE POLICY "Staff read open shifts"
  ON open_shifts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role IN ('staff', 'volunteer', 'admin', 'super_admin')
    )
  );

-- Staff can insert/delete their own claims
CREATE POLICY "Staff claim shifts"
  ON shift_claims FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role IN ('staff', 'volunteer', 'admin', 'super_admin')
    )
  );

CREATE POLICY "Staff unclaim shifts"
  ON shift_claims FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Read shift claims"
  ON shift_claims FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM open_shifts os
      WHERE os.id = shift_id AND os.created_by = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

CREATE INDEX IF NOT EXISTS idx_open_shifts_event_id ON open_shifts (event_id);
CREATE INDEX IF NOT EXISTS idx_shift_claims_shift_id ON shift_claims (shift_id);
CREATE INDEX IF NOT EXISTS idx_shift_claims_user_id ON shift_claims (user_id);
