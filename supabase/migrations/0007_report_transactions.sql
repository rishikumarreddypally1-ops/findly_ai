-- ============================================================================
-- 0007_report_transactions.sql
-- Findly AI — Atomic Report + Private Clue + Upload Link + Outbox Job RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Stateless Postgres Rate Limit Check
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_bucket_key text,
  p_window_seconds integer,
  p_max_requests integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.rate_limits%ROWTYPE;
  v_now timestamptz := now();
  v_window interval := make_interval(secs => GREATEST(1, p_window_seconds));
BEGIN
  INSERT INTO public.rate_limits (bucket_key, window_started_at, request_count, updated_at)
  VALUES (p_bucket_key, v_now, 1, v_now)
  ON CONFLICT (bucket_key) DO NOTHING;

  SELECT * INTO v_row
  FROM public.rate_limits
  WHERE bucket_key = p_bucket_key
  FOR UPDATE;

  IF v_row.window_started_at + v_window <= v_now THEN
    UPDATE public.rate_limits
    SET window_started_at = v_now, request_count = 1, updated_at = v_now
    WHERE bucket_key = p_bucket_key;
    RETURN true;
  END IF;

  IF v_row.request_count >= p_max_requests THEN
    RETURN false;
  END IF;

  UPDATE public.rate_limits
  SET request_count = v_row.request_count + 1, updated_at = v_now
  WHERE bucket_key = p_bucket_key;

  RETURN true;
END;
$$;

-- ----------------------------------------------------------------------------
-- Atomic Lost Report Creation (+ Private Clues + Image Validation Link + Job)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_lost_report_with_job(
  p_user_id uuid,
  p_title text,
  p_category_id text,
  p_description text,
  p_visible_traits text,
  p_location_id text,
  p_location_detail text,
  p_last_seen_at timestamptz,
  p_content_hash text,
  p_image_upload_id uuid DEFAULT NULL,
  p_detected_mime_type text DEFAULT NULL,
  p_sha256_checksum text DEFAULT NULL,
  p_clues_payload jsonb DEFAULT '[]'::jsonb,
  p_has_exact_clues boolean DEFAULT false,
  p_has_descriptive_clues boolean DEFAULT false,
  p_clue_count smallint DEFAULT 0
)
RETURNS TABLE (
  report_id uuid,
  job_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report_id uuid;
  v_job_id uuid;
  v_idempotency_key text;
BEGIN
  INSERT INTO public.lost_reports (
    user_id,
    title,
    category_id,
    description,
    visible_traits,
    location_id,
    location_detail,
    last_seen_at,
    primary_image_id,
    status,
    ai_status,
    content_hash
  )
  VALUES (
    p_user_id,
    p_title,
    p_category_id,
    p_description,
    p_visible_traits,
    p_location_id,
    p_location_detail,
    p_last_seen_at,
    p_image_upload_id,
    'active',
    'pending',
    p_content_hash
  )
  RETURNING id INTO v_report_id;

  IF p_image_upload_id IS NOT NULL THEN
    UPDATE public.image_uploads
    SET
      lost_report_id = v_report_id,
      detected_mime_type = p_detected_mime_type,
      sha256_checksum = p_sha256_checksum,
      status = 'validated',
      validated_at = now(),
      updated_at = now()
    WHERE id = p_image_upload_id
      AND user_id = p_user_id
      AND report_type = 'lost'
      AND lost_report_id IS NULL
      AND found_report_id IS NULL
      AND status = 'pending_validation';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Image upload reservation invalid or already linked';
    END IF;
  END IF;

  IF p_clue_count > 0 THEN
    INSERT INTO public.private_verification_data (
      user_id,
      report_type,
      lost_report_id,
      clues_payload,
      crypto_version,
      has_exact_clues,
      has_descriptive_clues,
      clue_count
    )
    VALUES (
      p_user_id,
      'lost',
      v_report_id,
      COALESCE(p_clues_payload, '[]'::jsonb),
      1,
      p_has_exact_clues,
      p_has_descriptive_clues,
      p_clue_count
    );
  END IF;

  v_idempotency_key := format('analyze_and_match:lost:%s:%s', v_report_id, p_content_hash);

  INSERT INTO public.background_jobs (
    job_type,
    payload,
    report_type,
    report_id,
    idempotency_key,
    status,
    available_at
  )
  VALUES (
    'analyze_and_match',
    jsonb_build_object(
      'reportType', 'lost',
      'reportId', v_report_id,
      'userId', p_user_id,
      'contentHash', p_content_hash
    ),
    'lost',
    v_report_id,
    v_idempotency_key,
    'pending',
    now()
  )
  RETURNING id INTO v_job_id;

  INSERT INTO public.audit_logs (
    actor_user_id,
    action,
    entity_type,
    entity_id,
    outcome,
    metadata
  )
  VALUES (
    p_user_id,
    'report_created',
    'lost_report',
    v_report_id::text,
    'success',
    jsonb_build_object(
      'hasImage', p_image_upload_id IS NOT NULL,
      'clueCount', p_clue_count
    )
  );

  RETURN QUERY SELECT v_report_id, v_job_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- Atomic Found Report Creation (+ Private Clues + Image Validation Link + Job)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_found_report_with_job(
  p_user_id uuid,
  p_title text,
  p_category_id text,
  p_description text,
  p_visible_traits text,
  p_item_condition text,
  p_location_id text,
  p_location_detail text,
  p_found_at timestamptz,
  p_content_hash text,
  p_image_upload_id uuid DEFAULT NULL,
  p_detected_mime_type text DEFAULT NULL,
  p_sha256_checksum text DEFAULT NULL,
  p_clues_payload jsonb DEFAULT '[]'::jsonb,
  p_has_exact_clues boolean DEFAULT false,
  p_has_descriptive_clues boolean DEFAULT false,
  p_clue_count smallint DEFAULT 0
)
RETURNS TABLE (
  report_id uuid,
  job_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report_id uuid;
  v_job_id uuid;
  v_idempotency_key text;
BEGIN
  INSERT INTO public.found_reports (
    user_id,
    title,
    category_id,
    description,
    visible_traits,
    item_condition,
    location_id,
    location_detail,
    found_at,
    primary_image_id,
    status,
    ai_status,
    content_hash
  )
  VALUES (
    p_user_id,
    p_title,
    p_category_id,
    p_description,
    p_visible_traits,
    p_item_condition,
    p_location_id,
    p_location_detail,
    p_found_at,
    p_image_upload_id,
    'active',
    'pending',
    p_content_hash
  )
  RETURNING id INTO v_report_id;

  IF p_image_upload_id IS NOT NULL THEN
    UPDATE public.image_uploads
    SET
      found_report_id = v_report_id,
      detected_mime_type = p_detected_mime_type,
      sha256_checksum = p_sha256_checksum,
      status = 'validated',
      validated_at = now(),
      updated_at = now()
    WHERE id = p_image_upload_id
      AND user_id = p_user_id
      AND report_type = 'found'
      AND lost_report_id IS NULL
      AND found_report_id IS NULL
      AND status = 'pending_validation';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Image upload reservation invalid or already linked';
    END IF;
  END IF;

  IF p_clue_count > 0 THEN
    INSERT INTO public.private_verification_data (
      user_id,
      report_type,
      found_report_id,
      clues_payload,
      crypto_version,
      has_exact_clues,
      has_descriptive_clues,
      clue_count
    )
    VALUES (
      p_user_id,
      'found',
      v_report_id,
      COALESCE(p_clues_payload, '[]'::jsonb),
      1,
      p_has_exact_clues,
      p_has_descriptive_clues,
      p_clue_count
    );
  END IF;

  v_idempotency_key := format('analyze_and_match:found:%s:%s', v_report_id, p_content_hash);

  INSERT INTO public.background_jobs (
    job_type,
    payload,
    report_type,
    report_id,
    idempotency_key,
    status,
    available_at
  )
  VALUES (
    'analyze_and_match',
    jsonb_build_object(
      'reportType', 'found',
      'reportId', v_report_id,
      'userId', p_user_id,
      'contentHash', p_content_hash
    ),
    'found',
    v_report_id,
    v_idempotency_key,
    'pending',
    now()
  )
  RETURNING id INTO v_job_id;

  INSERT INTO public.audit_logs (
    actor_user_id,
    action,
    entity_type,
    entity_id,
    outcome,
    metadata
  )
  VALUES (
    p_user_id,
    'report_created',
    'found_report',
    v_report_id::text,
    'success',
    jsonb_build_object(
      'hasImage', p_image_upload_id IS NOT NULL,
      'clueCount', p_clue_count
    )
  );

  RETURN QUERY SELECT v_report_id, v_job_id;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_lost_report_with_job(uuid, text, text, text, text, text, text, timestamptz, text, uuid, text, text, jsonb, boolean, boolean, smallint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_found_report_with_job(uuid, text, text, text, text, text, text, text, timestamptz, text, uuid, text, text, jsonb, boolean, boolean, smallint) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_lost_report_with_job(uuid, text, text, text, text, text, text, timestamptz, text, uuid, text, text, jsonb, boolean, boolean, smallint) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_found_report_with_job(uuid, text, text, text, text, text, text, text, timestamptz, text, uuid, text, text, jsonb, boolean, boolean, smallint) TO service_role;
