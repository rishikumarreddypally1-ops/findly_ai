-- ============================================================================
-- 0001_initial_schema.sql
-- Findly AI — Core Extensions, Lifecycle Enums, Tables, and Auth Triggers
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- ----------------------------------------------------------------------------
-- Separate Lifecycle State Machine Enums
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.report_status AS ENUM (
    'active',
    'potential_match',
    'verification_pending',
    'recovery_scheduled',
    'recovered',
    'rejected',
    'cancelled',
    'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.match_status AS ENUM (
    'suggested',
    'notified',
    'under_verification',
    'verified',
    'rejected',
    'dismissed',
    'expired',
    'recovered'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_status AS ENUM (
    'pending',
    'in_progress',
    'admin_review_required',
    'passed',
    'failed',
    'cancelled',
    'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.recovery_status AS ENUM (
    'pending',
    'scheduled',
    'token_issued',
    'handover_confirmed',
    'completed',
    'cancelled',
    'disputed',
    'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- Shared Trigger Function for `updated_at`
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles (1:1 with Supabase auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  campus_id text,
  avatar_url text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a standard `user` profile on Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
    'user'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. campus_locations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.campus_locations (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  zone_group text NOT NULL CHECK (
    zone_group IN ('academic', 'student_life', 'residential', 'transit', 'admin', 'general')
  ),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_campus_locations_updated_at ON public.campus_locations;
CREATE TRIGGER trg_campus_locations_updated_at
  BEFORE UPDATE ON public.campus_locations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. item_categories
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.item_categories (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  parent_group text NOT NULL CHECK (
    parent_group IN ('electronics', 'personal_carry', 'identity_keys', 'academics', 'general')
  ),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_item_categories_updated_at ON public.item_categories;
CREATE TRIGGER trg_item_categories_updated_at
  BEFORE UPDATE ON public.item_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. lost_reports
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lost_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  category_id text NOT NULL REFERENCES public.item_categories(id),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 5 AND 2000),
  visible_traits text,
  location_id text NOT NULL REFERENCES public.campus_locations(id),
  location_detail text,
  last_seen_at timestamptz NOT NULL,
  primary_image_id uuid,
  status public.report_status NOT NULL DEFAULT 'active',
  ai_status text NOT NULL DEFAULT 'pending' CHECK (
    ai_status IN ('pending', 'processing', 'completed', 'pending_retry', 'failed')
  ),
  content_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_lost_reports_updated_at ON public.lost_reports;
CREATE TRIGGER trg_lost_reports_updated_at
  BEFORE UPDATE ON public.lost_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. found_reports
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.found_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  category_id text NOT NULL REFERENCES public.item_categories(id),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 5 AND 2000),
  visible_traits text,
  item_condition text,
  location_id text NOT NULL REFERENCES public.campus_locations(id),
  location_detail text,
  found_at timestamptz NOT NULL,
  primary_image_id uuid,
  status public.report_status NOT NULL DEFAULT 'active',
  ai_status text NOT NULL DEFAULT 'pending' CHECK (
    ai_status IN ('pending', 'processing', 'completed', 'pending_retry', 'failed')
  ),
  content_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_found_reports_updated_at ON public.found_reports;
CREATE TRIGGER trg_found_reports_updated_at
  BEFORE UPDATE ON public.found_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. image_uploads (Tracks private Storage ownership & server magic-byte check)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.image_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  bucket_id text NOT NULL DEFAULT 'item-images' CHECK (bucket_id = 'item-images'),
  storage_path text NOT NULL UNIQUE,
  report_type text NOT NULL CHECK (report_type IN ('lost', 'found', 'verification_evidence')),
  lost_report_id uuid REFERENCES public.lost_reports(id) ON DELETE SET NULL,
  found_report_id uuid REFERENCES public.found_reports(id) ON DELETE SET NULL,
  declared_mime_type text NOT NULL CHECK (
    declared_mime_type IN ('image/jpeg', 'image/png', 'image/webp')
  ),
  detected_mime_type text CHECK (
    detected_mime_type IS NULL OR detected_mime_type IN ('image/jpeg', 'image/png', 'image/webp')
  ),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  sha256_checksum text,
  status text NOT NULL DEFAULT 'pending_validation' CHECK (
    status IN ('pending_validation', 'validated', 'rejected', 'deleted', 'expired_cleaned')
  ),
  expires_at timestamptz NOT NULL,
  validated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_image_uploads_single_report CHECK (
    NOT (lost_report_id IS NOT NULL AND found_report_id IS NOT NULL)
  )
);

DROP TRIGGER IF EXISTS trg_image_uploads_updated_at ON public.image_uploads;
CREATE TRIGGER trg_image_uploads_updated_at
  BEFORE UPDATE ON public.image_uploads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$ BEGIN
  ALTER TABLE public.lost_reports
    ADD CONSTRAINT fk_lost_reports_primary_image
    FOREIGN KEY (primary_image_id) REFERENCES public.image_uploads(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.found_reports
    ADD CONSTRAINT fk_found_reports_primary_image
    FOREIGN KEY (primary_image_id) REFERENCES public.image_uploads(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 7. private_verification_data (Strictly isolated encrypted/hashed clues)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.private_verification_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  report_type text NOT NULL CHECK (report_type IN ('lost', 'found')),
  lost_report_id uuid REFERENCES public.lost_reports(id) ON DELETE CASCADE,
  found_report_id uuid REFERENCES public.found_reports(id) ON DELETE CASCADE,
  clues_payload jsonb NOT NULL DEFAULT '[]'::jsonb,
  crypto_version smallint NOT NULL DEFAULT 1,
  has_exact_clues boolean NOT NULL DEFAULT false,
  has_descriptive_clues boolean NOT NULL DEFAULT false,
  clue_count smallint NOT NULL DEFAULT 0 CHECK (clue_count >= 0 AND clue_count <= 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_private_verification_report_link CHECK (
    (report_type = 'lost' AND lost_report_id IS NOT NULL AND found_report_id IS NULL)
    OR
    (report_type = 'found' AND found_report_id IS NOT NULL AND lost_report_id IS NULL)
  )
);

DROP TRIGGER IF EXISTS trg_private_verification_data_updated_at ON public.private_verification_data;
CREATE TRIGGER trg_private_verification_data_updated_at
  BEFORE UPDATE ON public.private_verification_data
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. item_fingerprints (Public AI-extracted attributes & vector embedding)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.item_fingerprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type text NOT NULL CHECK (report_type IN ('lost', 'found')),
  lost_report_id uuid REFERENCES public.lost_reports(id) ON DELETE CASCADE,
  found_report_id uuid REFERENCES public.found_reports(id) ON DELETE CASCADE,
  content_hash text NOT NULL,
  primary_colors text[] NOT NULL DEFAULT '{}',
  shape_form text,
  patterns_textures text[] NOT NULL DEFAULT '{}',
  visible_brand_logo text,
  distinctive_features text[] NOT NULL DEFAULT '{}',
  uncertainties text[] NOT NULL DEFAULT '{}',
  raw_structured jsonb NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(768),
  embedding_model text,
  embedding_dim integer,
  model_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_item_fingerprints_report_link CHECK (
    (report_type = 'lost' AND lost_report_id IS NOT NULL AND found_report_id IS NULL)
    OR
    (report_type = 'found' AND found_report_id IS NOT NULL AND lost_report_id IS NULL)
  )
);

DROP TRIGGER IF EXISTS trg_item_fingerprints_updated_at ON public.item_fingerprints;
CREATE TRIGGER trg_item_fingerprints_updated_at
  BEFORE UPDATE ON public.item_fingerprints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. matches (Separate Match Lifecycle)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lost_report_id uuid NOT NULL REFERENCES public.lost_reports(id) ON DELETE CASCADE,
  found_report_id uuid NOT NULL REFERENCES public.found_reports(id) ON DELETE CASCADE,
  status public.match_status NOT NULL DEFAULT 'suggested',
  match_tier text NOT NULL CHECK (
    match_tier IN ('strong_potential', 'potential', 'uncertain', 'rejected')
  ),
  compatibility_score numeric(5,2) NOT NULL CHECK (
    compatibility_score >= 0 AND compatibility_score <= 100
  ),
  score_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  explanation jsonb NOT NULL DEFAULT '{}'::jsonb,
  lost_user_dismissed boolean NOT NULL DEFAULT false,
  found_user_dismissed boolean NOT NULL DEFAULT false,
  dismissed_lost_hash text,
  dismissed_found_hash text,
  notified_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_matches_lost_found UNIQUE (lost_report_id, found_report_id)
);

DROP TRIGGER IF EXISTS trg_matches_updated_at ON public.matches;
CREATE TRIGGER trg_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. verifications (Separate Verification Lifecycle)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  lost_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  found_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  clue_scenario text NOT NULL CHECK (
    clue_scenario IN ('both', 'finder_only', 'owner_only', 'neither')
  ),
  status public.verification_status NOT NULL DEFAULT 'pending',
  claimant_passed boolean NOT NULL DEFAULT false,
  finder_check_passed boolean NOT NULL DEFAULT false,
  claimant_attempts smallint NOT NULL DEFAULT 0 CHECK (claimant_attempts BETWEEN 0 AND 5),
  finder_attempts smallint NOT NULL DEFAULT 0 CHECK (finder_attempts BETWEEN 0 AND 5),
  evidence_upload_ids uuid[] NOT NULL DEFAULT '{}',
  evidence_note text,
  admin_notes text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_verifications_updated_at ON public.verifications;
CREATE TRIGGER trg_verifications_updated_at
  BEFORE UPDATE ON public.verifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. verification_attempts (Stores attempt metadata only, never guesses)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verification_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_id uuid NOT NULL REFERENCES public.verifications(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('claimant_answer', 'finder_observation')),
  passed boolean NOT NULL,
  attempt_number smallint NOT NULL CHECK (attempt_number BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 12. recovery_sessions (Separate Recovery Lifecycle + Hashed Tokens)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recovery_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_id uuid NOT NULL UNIQUE REFERENCES public.verifications(id) ON DELETE RESTRICT,
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE RESTRICT,
  lost_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  found_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status public.recovery_status NOT NULL DEFAULT 'pending',
  pickup_location_id text REFERENCES public.campus_locations(id),
  pickup_location_detail text,
  pickup_time timestamptz,
  owner_confirmed_schedule boolean NOT NULL DEFAULT false,
  finder_confirmed_schedule boolean NOT NULL DEFAULT false,
  qr_token_hash text,
  otp_hash text,
  otp_attempt_count smallint NOT NULL DEFAULT 0 CHECK (otp_attempt_count BETWEEN 0 AND 5),
  token_version integer NOT NULL DEFAULT 0,
  handover_token_expires_at timestamptz,
  handover_token_used_at timestamptz,
  finder_confirmed_handover boolean NOT NULL DEFAULT false,
  owner_confirmed_handover boolean NOT NULL DEFAULT false,
  dispute_reason text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_recovery_sessions_updated_at ON public.recovery_sessions;
CREATE TRIGGER trg_recovery_sessions_updated_at
  BEFORE UPDATE ON public.recovery_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 13. recovery_events (Recovery Passport timeline)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recovery_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.recovery_sessions(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 14. notifications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link_path text,
  dedupe_key text NOT NULL UNIQUE,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 15. background_jobs (Durable Vercel-compatible outbox with fencing tokens)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.background_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type text NOT NULL CHECK (
    job_type IN ('analyze_and_match', 'rematch_report', 'cleanup_abandoned_uploads')
  ),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  report_type text CHECK (report_type IS NULL OR report_type IN ('lost', 'found')),
  report_id uuid,
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'processing', 'retry_scheduled', 'completed', 'failed_permanent')
  ),
  attempt_count smallint NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts smallint NOT NULL DEFAULT 5 CHECK (max_attempts >= 1),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_expires_at timestamptz,
  worker_id text,
  lease_token uuid,
  last_error text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_background_jobs_updated_at ON public.background_jobs;
CREATE TRIGGER trg_background_jobs_updated_at
  BEFORE UPDATE ON public.background_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 16. rate_limits (Stateless Postgres rate-limit counters)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 17. audit_logs (Sanitized security & state-transition audit trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('success', 'denied', 'failed')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
