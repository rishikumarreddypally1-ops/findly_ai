-- ============================================================================
-- 0005_indexes_and_constraints.sql
-- Findly AI — Indexes, Uniqueness Constraints, and Fenced Job Queue RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Performance Indexes & Partial Uniqueness Constraints
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);

CREATE INDEX IF NOT EXISTS idx_lost_reports_active_lookup
  ON public.lost_reports (status, category_id, location_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lost_reports_user
  ON public.lost_reports (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_found_reports_active_lookup
  ON public.found_reports (status, category_id, location_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_found_reports_user
  ON public.found_reports (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_image_uploads_user_status
  ON public.image_uploads (user_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_image_uploads_cleanup
  ON public.image_uploads (status, expires_at)
  WHERE status = 'pending_validation';

CREATE UNIQUE INDEX IF NOT EXISTS uq_private_verification_lost
  ON public.private_verification_data (lost_report_id)
  WHERE lost_report_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_private_verification_found
  ON public.private_verification_data (found_report_id)
  WHERE found_report_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_item_fingerprints_lost
  ON public.item_fingerprints (lost_report_id)
  WHERE lost_report_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_item_fingerprints_found
  ON public.item_fingerprints (found_report_id)
  WHERE found_report_id IS NOT NULL;

-- HNSW index for pgvector cosine similarity matching
CREATE INDEX IF NOT EXISTS idx_item_fingerprints_embedding_hnsw
  ON public.item_fingerprints USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_matches_lost_score
  ON public.matches (lost_report_id, compatibility_score DESC);
CREATE INDEX IF NOT EXISTS idx_matches_found_score
  ON public.matches (found_report_id, compatibility_score DESC);
CREATE INDEX IF NOT EXISTS idx_matches_status
  ON public.matches (status);

-- Only one non-terminal verification may exist per match
CREATE UNIQUE INDEX IF NOT EXISTS uq_verifications_active_match
  ON public.verifications (match_id)
  WHERE status NOT IN ('failed', 'cancelled', 'expired');
CREATE INDEX IF NOT EXISTS idx_verifications_status
  ON public.verifications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_verification_attempts_lookup
  ON public.verification_attempts (verification_id, actor_user_id, side);

CREATE INDEX IF NOT EXISTS idx_recovery_sessions_participants
  ON public.recovery_sessions (lost_user_id, found_user_id, status);
CREATE INDEX IF NOT EXISTS idx_recovery_events_timeline
  ON public.recovery_events (session_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read, created_at DESC);

-- Prevent duplicate active/queued background jobs with the same idempotency key
CREATE UNIQUE INDEX IF NOT EXISTS uq_background_jobs_active_idempotency
  ON public.background_jobs (idempotency_key)
  WHERE status IN ('pending', 'processing', 'retry_scheduled');

CREATE INDEX IF NOT EXISTS idx_background_jobs_claimable
  ON public.background_jobs (status, available_at, lease_expires_at, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs (entity_type, entity_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- Concurrency-Safe Background Job Functions (FOR UPDATE SKIP LOCKED + Fencing)
-- Note: Executed by server-side workers using `service_role`.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_background_job(
  p_worker_id text,
  p_lease_seconds integer DEFAULT 120
)
RETURNS SETOF public.background_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lease_token uuid := gen_random_uuid();
BEGIN
  RETURN QUERY
  WITH next_job AS (
    SELECT bj.id
    FROM public.background_jobs bj
    WHERE (
      (bj.status IN ('pending', 'retry_scheduled') AND bj.available_at <= now())
      OR
      (bj.status = 'processing' AND bj.lease_expires_at IS NOT NULL AND bj.lease_expires_at < now())
    )
    AND bj.attempt_count < bj.max_attempts
    ORDER BY bj.available_at ASC, bj.created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  )
  UPDATE public.background_jobs bj
  SET
    status = 'processing',
    worker_id = p_worker_id,
    lease_token = v_lease_token,
    lease_expires_at = now() + make_interval(secs => GREATEST(30, p_lease_seconds)),
    updated_at = now()
  FROM next_job
  WHERE bj.id = next_job.id
  RETURNING bj.*;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_background_job(
  p_job_id uuid,
  p_lease_token uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated integer;
BEGIN
  -- Fencing check: stale workers whose lease expired cannot overwrite a newer lease
  UPDATE public.background_jobs
  SET
    status = 'completed',
    lease_expires_at = NULL,
    completed_at = now(),
    last_error = NULL,
    updated_at = now()
  WHERE id = p_job_id
    AND lease_token = p_lease_token
    AND status = 'processing';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.fail_background_job(
  p_job_id uuid,
  p_lease_token uuid,
  p_error text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.background_jobs%ROWTYPE;
  v_next_attempts smallint;
  v_next_status text;
  v_backoff_seconds integer;
BEGIN
  SELECT * INTO v_job
  FROM public.background_jobs
  WHERE id = p_job_id
    AND lease_token = p_lease_token
    AND status = 'processing'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'stale_lease';
  END IF;

  v_next_attempts := v_job.attempt_count + 1;

  IF v_next_attempts >= v_job.max_attempts THEN
    v_next_status := 'failed_permanent';
    v_backoff_seconds := 0;
  ELSE
    v_next_status := 'retry_scheduled';
    -- Exponential backoff: 30s, 120s, 480s, 1800s
    v_backoff_seconds := LEAST(1800, (30 * power(4, GREATEST(0, v_next_attempts - 1)))::integer);
  END IF;

  UPDATE public.background_jobs
  SET
    attempt_count = v_next_attempts,
    status = v_next_status,
    available_at = now() + make_interval(secs => v_backoff_seconds),
    lease_expires_at = NULL,
    last_error = left(COALESCE(p_error, 'Unknown error'), 1000),
    updated_at = now()
  WHERE id = p_job_id;

  RETURN v_next_status;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_background_job(text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_background_job(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_background_job(uuid, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_background_job(text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_background_job(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_background_job(uuid, uuid, text) TO service_role;
