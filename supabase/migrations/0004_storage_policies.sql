-- ============================================================================
-- 0004_storage_policies.sql
-- Findly AI — Private Storage Bucket (`item-images`) & Restrictive RLS
-- ============================================================================

-- Create private bucket with 5 MiB size limit and strict image MIME allowlist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-images',
  'item-images',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Supabase enables RLS on storage.objects by default (owned by supabase_storage_admin).
-- Omitting `ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY` keeps this
-- migration compatible with Supabase Dashboard SQL Editor without ownership errors.

-- Drop any permissive or legacy policies for this bucket if present
DROP POLICY IF EXISTS item_images_insert_own_folder ON storage.objects;
DROP POLICY IF EXISTS item_images_select_none ON storage.objects;
DROP POLICY IF EXISTS item_images_update_none ON storage.objects;
DROP POLICY IF EXISTS item_images_delete_none ON storage.objects;

-- Authenticated users may upload ONLY into their own `{auth.uid()}/...` prefix
-- (and only for jpeg/png/webp extensions). Server endpoints still verify
-- actual file magic bytes and `image_uploads` reservation before linking.
CREATE POLICY item_images_insert_own_folder
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'item-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] IN ('lost', 'found', 'verification_evidence')
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
  );

-- Intentionally NO `SELECT`, `UPDATE`, or `DELETE` policies for `anon` or
-- `authenticated` on `storage.objects` for `item-images`:
--   1. Prevents reading unvalidated uploads or guessing storage URLs.
--   2. Prevents one user from overwriting or deleting another user's images.
--   3. Authorized reads happen strictly via short-lived signed URLs issued by
--      `/api/images/signed-url` after verifying `image_uploads.status = 'validated'`.
--   4. Image replacements and abandoned-upload cleanup run on the server via `service_role`.
