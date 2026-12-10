-- ============================================================================
-- 0003_safe_views_and_permissions.sql
-- Findly AI — Safe Invoker Views with Explicit Column Whitelists & Minimal Grants
-- ============================================================================

-- Revoke broad defaults from anon and authenticated before applying explicit grants
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. public_profiles_view
-- Exposes non-sensitive display identity only (excludes email, campus_id, role).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.public_profiles_view
WITH (security_invoker = true) AS
SELECT
  p.id,
  p.full_name,
  p.avatar_url
FROM public.profiles p;

-- ----------------------------------------------------------------------------
-- 2. safe_public_reports_view
-- Explicitly lists safe public report columns for active listings only.
-- Excludes user_id, content_hash, primary_image_id, and private clues.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.safe_public_reports_view
WITH (security_invoker = true) AS
SELECT
  lr.id,
  'lost'::text AS report_type,
  lr.title,
  lr.category_id,
  lr.description,
  lr.visible_traits,
  NULL::text AS item_condition,
  lr.location_id,
  lr.location_detail,
  lr.last_seen_at AS occurred_at,
  (lr.primary_image_id IS NOT NULL) AS has_image,
  lr.status,
  lr.ai_status,
  lr.created_at
FROM public.lost_reports lr
WHERE lr.status IN ('active', 'potential_match')

UNION ALL

SELECT
  fr.id,
  'found'::text AS report_type,
  fr.title,
  fr.category_id,
  fr.description,
  fr.visible_traits,
  fr.item_condition,
  fr.location_id,
  fr.location_detail,
  fr.found_at AS occurred_at,
  (fr.primary_image_id IS NOT NULL) AS has_image,
  fr.status,
  fr.ai_status,
  fr.created_at
FROM public.found_reports fr
WHERE fr.status IN ('active', 'potential_match');

-- ----------------------------------------------------------------------------
-- 3. safe_public_matches_view
-- Exposes match explanation fields without internal dismissal hashes.
-- Underlying `matches` RLS ensures only participants see their own matches.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.safe_public_matches_view
WITH (security_invoker = true) AS
SELECT
  m.id,
  m.lost_report_id,
  m.found_report_id,
  m.status,
  m.match_tier,
  m.compatibility_score,
  m.score_breakdown,
  m.explanation,
  m.lost_user_dismissed,
  m.found_user_dismissed,
  m.notified_at,
  m.expires_at,
  m.created_at,
  m.updated_at
FROM public.matches m;

-- ----------------------------------------------------------------------------
-- Explicit Minimal Grants
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO authenticated;

-- Reference tables
GRANT SELECT ON public.campus_locations TO authenticated;
GRANT SELECT ON public.item_categories TO authenticated;

-- Own profile (column-restricted update)
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, campus_id, avatar_url) ON public.profiles TO authenticated;

-- Reports, matches, recovery events (RLS-scoped reads; item_fingerprints is server-only)
GRANT SELECT ON public.lost_reports TO authenticated;
GRANT SELECT ON public.found_reports TO authenticated;
GRANT SELECT ON public.matches TO authenticated;
GRANT SELECT ON public.recovery_events TO authenticated;

-- Notifications (own read + read-flag update)
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (is_read, read_at) ON public.notifications TO authenticated;

-- Safe invoker views
GRANT SELECT ON public.public_profiles_view TO authenticated;
GRANT SELECT ON public.safe_public_reports_view TO authenticated;
GRANT SELECT ON public.safe_public_matches_view TO authenticated;

-- Ensure service_role retains full server capability
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
