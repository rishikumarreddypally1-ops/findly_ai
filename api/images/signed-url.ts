import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { signedImageUrlRequestSchema } from '../../src/schemas/report.js';
import { requireAuthUser } from '../_lib/auth.js';
import { parseJsonBody, requireMethod, sendError, sendValidationError } from '../_lib/http.js';
import { createSignedReadUrlForImageId } from '../_lib/images.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export function createSignedUrlHandler(deps?: { adminClient?: SupabaseClient }) {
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

    const parsed = signedImageUrlRequestSchema.safeParse(body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    const { reportType, reportId } = parsed.data;
    const table = reportType === 'lost' ? 'lost_reports' : 'found_reports';

    const { data: report, error } = await admin
      .from(table)
      .select('id, user_id, status, primary_image_id')
      .eq('id', reportId)
      .maybeSingle<{
        id: string;
        user_id: string;
        status: string;
        primary_image_id: string | null;
      }>();

    if (error || !report) {
      sendError(res, 404, 'REPORT_NOT_FOUND', 'Report was not found.');
      return;
    }

    const isOwner = report.user_id === user.id;
    const isPubliclyViewable = report.status === 'active' || report.status === 'potential_match';

    if (!isOwner && !isPubliclyViewable) {
      sendError(res, 403, 'FORBIDDEN', 'You are not authorized to view this report image.');
      return;
    }

    if (!report.primary_image_id) {
      sendError(res, 404, 'IMAGE_NOT_FOUND', 'This report does not have an attached image.');
      return;
    }

    const signedUrl = await createSignedReadUrlForImageId(admin, report.primary_image_id, 120);
    if (!signedUrl) {
      sendError(res, 404, 'IMAGE_UNAVAILABLE', 'Validated image is unavailable.');
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ signedUrl, expiresInSeconds: 120 });
  };
}

export default createSignedUrlHandler();
