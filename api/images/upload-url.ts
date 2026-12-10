import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { uploadUrlRequestSchema } from '../../src/schemas/report.js';
import { requireAuthUser } from '../_lib/auth.js';
import { parseJsonBody, requireMethod, sendError, sendValidationError } from '../_lib/http.js';
import { enforceRateLimit } from '../_lib/rateLimit.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export function createUploadUrlHandler(deps?: { adminClient?: SupabaseClient }) {
  return async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
    if (!requireMethod(req, res, ['POST'])) {
      return;
    }

    let admin: SupabaseClient;
    try {
      admin = deps?.adminClient ?? getSupabaseAdmin();
    } catch {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Storage service is not configured.');
      return;
    }

    const user = await requireAuthUser(req, res, admin);
    if (!user) {
      return;
    }

    const body = parseJsonBody(req);
    if (body === null) {
      sendError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
      return;
    }

    const parsed = uploadUrlRequestSchema.safeParse(body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const allowed = await enforceRateLimit(admin, `upload_url:${user.id}`, 60, 15);
      if (!allowed) {
        sendError(
          res,
          429,
          'RATE_LIMITED',
          'Too many image upload requests. Please wait a minute and try again.',
        );
        return;
      }
    } catch {
      sendError(res, 500, 'RATE_LIMIT_ERROR', 'Unable to verify upload rate limit.');
      return;
    }

    const { reportType, fileExt, declaredMimeType, fileSizeBytes } = parsed.data;
    const safeExt = fileExt === 'jpeg' ? 'jpg' : fileExt;
    const storagePath = `${user.id}/${reportType}/${crypto.randomUUID()}.${safeExt}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const { data: uploadRecord, error: insertError } = await admin
      .from('image_uploads')
      .insert({
        user_id: user.id,
        bucket_id: 'item-images',
        storage_path: storagePath,
        report_type: reportType,
        declared_mime_type: declaredMimeType,
        file_size_bytes: fileSizeBytes,
        status: 'pending_validation',
        expires_at: expiresAt,
      })
      .select('id, storage_path, expires_at')
      .single<{ id: string; storage_path: string; expires_at: string }>();

    if (insertError || !uploadRecord) {
      sendError(res, 500, 'UPLOAD_RESERVATION_FAILED', 'Unable to reserve upload slot.');
      return;
    }

    const { data: signedUpload, error: signError } = await admin.storage
      .from('item-images')
      .createSignedUploadUrl(storagePath);

    if (signError || !signedUpload) {
      await admin.from('image_uploads').delete().eq('id', uploadRecord.id);
      sendError(res, 500, 'UPLOAD_SIGN_FAILED', 'Unable to create signed upload permission.');
      return;
    }

    res.status(200).json({
      uploadId: uploadRecord.id,
      path: uploadRecord.storage_path,
      token: signedUpload.token,
      signedUrl: signedUpload.signedUrl,
      expiresAt: uploadRecord.expires_at,
    });
  };
}

export default createUploadUrlHandler();
