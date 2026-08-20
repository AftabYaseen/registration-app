-- =============================================================
-- TEST DATA SEED — 3 sample events for local / staging testing
-- Run this in the Supabase SQL editor.
-- To remove everything: DELETE FROM events WHERE 'test' = ANY(tags);
-- =============================================================

DO $$
DECLARE
  owner_id   uuid;
  event1_id  uuid;
  event2_id  uuid;
  event3_id  uuid;
BEGIN

  -- Use the first super_admin (or fall back to the first admin)
  SELECT id INTO owner_id
  FROM user_profiles
  WHERE role IN ('super_admin', 'admin')
  ORDER BY
    CASE role WHEN 'super_admin' THEN 0 ELSE 1 END,
    created_at
  LIMIT 1;

  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'No admin/super_admin found — create one first.';
  END IF;

  -- ── Event 1: in-person, mixed free + paid tickets ──────────
  INSERT INTO events (
    title, slug, description, short_description,
    start_date, end_date, timezone,
    is_virtual,
    venue_name, venue_address, venue_city, venue_state, venue_country,
    max_attendees,
    registration_start_date, registration_end_date,
    contact_email, tags,
    tax_enabled, tax_rate, tax_label,
    status, approval_status, created_by
  ) VALUES (
    '[TEST] Annual Tech Summit 2025',
    'test-annual-tech-summit-2025',
    '<p>A full-day technology conference covering AI, cloud infrastructure, and modern web development. Includes keynotes, workshops, and networking sessions.</p><p>This is a <strong>test event</strong> — feel free to register and explore all features.</p>',
    'Full-day tech conference with AI, cloud, and web dev tracks.',
    NOW() + INTERVAL '30 days',
    NOW() + INTERVAL '30 days' + INTERVAL '8 hours',
    'America/New_York',
    false,
    'Convention Center Downtown', '123 Main Street', 'New York', 'NY', 'US',
    200,
    NOW() - INTERVAL '1 day',
    NOW() + INTERVAL '29 days',
    'test@example.com',
    ARRAY['test', 'demo', 'tech', 'conference'],
    false, 0, null,
    'published', 'approved', owner_id
  )
  RETURNING id INTO event1_id;

  INSERT INTO ticket_types (event_id, name, description, price, quantity_available, quantity_sold, is_active)
  VALUES
    (event1_id, 'General Admission',    'Full day access to all sessions and networking lunch.',           0.00, 100, 0, true),
    (event1_id, 'VIP Pass',             'Priority seating, speaker meet-and-greet, and exclusive dinner.', 99.00,  50, 0, true),
    (event1_id, 'Workshop Add-on',      'Hands-on afternoon workshop (select one at registration).',       49.00,  30, 0, true);

  -- ── Event 2: virtual, paid only ────────────────────────────
  INSERT INTO events (
    title, slug, description, short_description,
    start_date, end_date, timezone,
    is_virtual, virtual_platform, virtual_link,
    max_attendees,
    registration_start_date, registration_end_date,
    contact_email, tags,
    tax_enabled, tax_rate, tax_label,
    status, approval_status, created_by
  ) VALUES (
    '[TEST] Online Design Workshop',
    'test-online-design-workshop',
    '<p>A 3-hour live online workshop covering UX principles, Figma prototyping, and accessibility best practices. Interactive Q&A included.</p><p>This is a <strong>test event</strong> — you can safely register and try the payment flow.</p>',
    'Live 3-hour UX and Figma workshop — interactive Q&A included.',
    NOW() + INTERVAL '14 days',
    NOW() + INTERVAL '14 days' + INTERVAL '3 hours',
    'America/Chicago',
    true, 'Zoom', 'https://zoom.us/test-link',
    80,
    NOW() - INTERVAL '2 days',
    NOW() + INTERVAL '13 days',
    'test@example.com',
    ARRAY['test', 'demo', 'design', 'virtual'],
    false, 0, null,
    'published', 'approved', owner_id
  )
  RETURNING id INTO event2_id;

  INSERT INTO ticket_types (event_id, name, description, price, quantity_available, quantity_sold, is_active)
  VALUES
    (event2_id, 'Standard Ticket', 'Full workshop access with recording afterwards.', 29.00, 60, 0, true),
    (event2_id, 'Team Bundle (5 seats)', 'Five seats — share the link with your team.', 99.00, 10, 0, true);

  -- ── Event 3: in-person, free community event ───────────────
  INSERT INTO events (
    title, slug, description, short_description,
    start_date, end_date, timezone,
    is_virtual,
    venue_name, venue_address, venue_city, venue_state, venue_country,
    max_attendees,
    registration_start_date, registration_end_date,
    contact_email, tags,
    tax_enabled,
    status, approval_status, created_by
  ) VALUES (
    '[TEST] Community Meetup — August',
    'test-community-meetup-august',
    '<p>Monthly community meetup with lightning talks, open discussion, and free pizza. Everyone is welcome regardless of experience level.</p><p>This is a <strong>test event</strong> — registration is free so you can test the free-ticket confirmation flow.</p>',
    'Free monthly meetup — lightning talks, discussion, and pizza.',
    NOW() + INTERVAL '7 days',
    NOW() + INTERVAL '7 days' + INTERVAL '2 hours',
    'America/Los_Angeles',
    false,
    'Local Library — Community Room', '456 Oak Avenue', 'San Francisco', 'CA', 'US',
    50,
    NOW() - INTERVAL '3 days',
    NOW() + INTERVAL '6 days',
    'test@example.com',
    ARRAY['test', 'demo', 'community', 'free'],
    false,
    'published', 'approved', owner_id
  )
  RETURNING id INTO event3_id;

  INSERT INTO ticket_types (event_id, name, description, price, quantity_available, quantity_sold, is_active)
  VALUES
    (event3_id, 'Free Attendance', 'Reserve your spot — free entry for all.', 0.00, 50, 0, true);

  RAISE NOTICE 'Seed complete. Events created: %, %, %', event1_id, event2_id, event3_id;
  RAISE NOTICE 'To remove later: DELETE FROM events WHERE ''test'' = ANY(tags);';

END $$;
