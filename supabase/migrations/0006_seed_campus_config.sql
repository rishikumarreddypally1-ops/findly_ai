-- ============================================================================
-- 0006_seed_campus_config.sql
-- Findly AI — Repeatable Default Campus Locations & Item Categories Seed
-- ============================================================================

INSERT INTO public.campus_locations (id, name, zone_group, sort_order, is_active)
VALUES
  ('library', 'Library', 'academic', 10, true),
  ('cafeteria', 'Cafeteria', 'student_life', 20, true),
  ('academic_blocks', 'Academic Blocks', 'academic', 30, true),
  ('laboratories', 'Laboratories', 'academic', 40, true),
  ('auditorium', 'Auditorium', 'student_life', 50, true),
  ('sports_complex', 'Sports Complex', 'student_life', 60, true),
  ('hostel', 'Hostel', 'residential', 70, true),
  ('parking_area', 'Parking Area', 'transit', 80, true),
  ('administrative_office', 'Administrative Office', 'admin', 90, true),
  ('other', 'Other', 'general', 100, true)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  zone_group = EXCLUDED.zone_group,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;

INSERT INTO public.item_categories (id, name, parent_group, sort_order, is_active)
VALUES
  ('phone', 'Mobile Phone', 'electronics', 10, true),
  ('earbuds', 'Earbuds & Headphones', 'electronics', 20, true),
  ('watch', 'Watch & Wearable', 'electronics', 30, true),
  ('wallet', 'Wallet & Purse', 'personal_carry', 40, true),
  ('bag', 'Bag & Backpack', 'personal_carry', 50, true),
  ('id_card', 'Identity Card', 'identity_keys', 60, true),
  ('keys', 'Keys & Keychains', 'identity_keys', 70, true),
  ('books', 'Books & Notebooks', 'academics', 80, true),
  ('other', 'Other Belongings', 'general', 90, true)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  parent_group = EXCLUDED.parent_group,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;
