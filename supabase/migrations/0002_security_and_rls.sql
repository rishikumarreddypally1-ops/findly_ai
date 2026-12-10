-- ============================================================================
-- 0002_security_and_rls.sql
-- Findly AI — Row Level Security, Role Protection, and Sensitive Isolation
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Enable RLS on ALL 17 Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.found_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.image_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_verification_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_fingerprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.background_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- Guard: Block Client Self-Promotion to Admin or Immutable Column Edits
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated') THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Permission denied: cannot modify profile role';
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Permission denied: cannot modify profile id';
    END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Permission denied: email is managed by Auth';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_update ON public.profiles;
CREATE TRIGGER trg_guard_profile_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_update();

-- Guard: Restrict client notification updates to read state only
CREATE OR REPLACE FUNCTION public.guard_notification_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated') THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.type IS DISTINCT FROM OLD.type
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.body IS DISTINCT FROM OLD.body
       OR NEW.link_path IS DISTINCT FROM OLD.link_path
       OR NEW.dedupe_key IS DISTINCT FROM OLD.dedupe_key THEN
      RAISE EXCEPTION 'Permission denied: only notification read state may be updated';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_notification_update ON public.notifications;
CREATE TRIGGER trg_guard_notification_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notification_update();

-- ----------------------------------------------------------------------------
-- 1. profiles (Own row only; never expose other users' emails/roles)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- 2 & 3. campus_locations & item_categories (Active reference data read)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS campus_locations_select_active ON public.campus_locations;
CREATE POLICY campus_locations_select_active
  ON public.campus_locations FOR SELECT
  TO authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS item_categories_select_active ON public.item_categories;
CREATE POLICY item_categories_select_active
  ON public.item_categories FOR SELECT
  TO authenticated
  USING (is_active = true);

-- ----------------------------------------------------------------------------
-- 4 & 5. lost_reports & found_reports
-- Authenticated users may read active public reports or their own reports.
-- All mutations go through server-side `/api/reports/*` RPCs so ACID jobs,
-- magic-byte validation, and clue encryption cannot be bypassed.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS lost_reports_select_active_or_own ON public.lost_reports;
CREATE POLICY lost_reports_select_active_or_own
  ON public.lost_reports FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR status IN ('active', 'potential_match')
  );

DROP POLICY IF EXISTS found_reports_select_active_or_own ON public.found_reports;
CREATE POLICY found_reports_select_active_or_own
  ON public.found_reports FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR status IN ('active', 'potential_match')
  );

-- ----------------------------------------------------------------------------
-- 8. item_fingerprints — SERVER-CONTROLLED (zero direct client access)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS item_fingerprints_select_allowed ON public.item_fingerprints;

-- ----------------------------------------------------------------------------
-- 9. matches (Readable ONLY by lost or found report owner; writes server-only)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS matches_select_participant ON public.matches;
CREATE POLICY matches_select_participant
  ON public.matches FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lost_reports lr
      WHERE lr.id = matches.lost_report_id AND lr.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.found_reports fr
      WHERE fr.id = matches.found_report_id AND fr.user_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 13. recovery_events (Readable ONLY by session participants; writes server-only)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS recovery_events_select_participant ON public.recovery_events;
CREATE POLICY recovery_events_select_participant
  ON public.recovery_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.recovery_sessions rs
      WHERE rs.id = recovery_events.session_id
        AND (rs.lost_user_id = auth.uid() OR rs.found_user_id = auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- 14. notifications (Owner reads and marks read only; inserts server-only)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- SENSITIVE TABLES — ZERO DIRECT CLIENT ACCESS
-- Intentionally NO policies for `anon` or `authenticated` on:
--   - private_verification_data (encrypted/hashed secret clues)
--   - item_fingerprints (server-controlled AI visual fingerprints & vectors)
--   - verifications (internal verification flags & admin notes)
--   - verification_attempts (security attempt metadata)
--   - recovery_sessions (hashed QR/OTP tokens & attempt counts)
--   - image_uploads (unvalidated storage paths & checksums)
--   - background_jobs (worker leases & error strings)
--   - rate_limits (throttling counters)
--   - audit_logs (security audit log)
-- All authorized reads/writes for these tables execute exclusively via
-- verified Vercel `/api/*` endpoints using strict server-side projections.
-- ----------------------------------------------------------------------------
