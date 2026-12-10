import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { AiStatus } from '../../../src/types/database.js';
import type { ReportStatus } from '../../../src/types/domain.js';
import { requireAuthUser } from '../../_lib/auth.js';
import { getQueryString, requireMethod, sendError } from '../../_lib/http.js';
import { createSignedReadUrlForImageId } from '../../_lib/images.js';
import { toSafeReportDto } from '../../_lib/projections.js';
import { getSupabaseAdmin } from '../../_lib/supabaseAdmin.js';

const paramsSchema = z.object({
  type: z.enum(['lost', 'found']),
  id: z.string().uuid(),
});

export function createReportDetailHandler(deps?: { adminClient?: SupabaseClient }) {
  return async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
    if (!requireMethod(req, res, ['GET'])) {
      return;
    }

    let admin: SupabaseClient;
    try {
      admin = deps?.adminClient ?? getSupabaseAdmin();
    } catch {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Database service is not configured.');
      return;
    }

    const user = await requireAuthUser(req, res, admin);
    if (!user) {
      return;
    }

    const parsedParams = paramsSchema.safeParse({
      type: getQueryString(req, 'type'),
      id: getQueryString(req, 'id'),
    });

    if (!parsedParams.success) {
      sendError(res, 400, 'INVALID_PARAMETERS', 'Valid report type and UUID are required.');
      return;
    }

    const { type, id } = parsedParams.data;
    const table = type === 'lost' ? 'lost_reports' : 'found_reports';
    const selectCols =
      type === 'lost'
        ? 'id, user_id, title, category_id, description, visible_traits, location_id, location_detail, last_seen_at, primary_image_id, status, ai_status, created_at'
        : 'id, user_id, title, category_id, description, visible_traits, item_condition, location_id, location_detail, found_at, primary_image_id, status, ai_status, created_at';

    const { data: row, error } = await admin
      .from(table)
      .select(selectCols)
      .eq('id', id)
      .maybeSingle<{
        id: string;
        user_id: string;
        title: string;
        category_id: string;
        description: string;
        visible_traits: string | null;
        item_condition?: string | null;
        location_id: string;
        location_detail: string | null;
        last_seen_at?: string;
        found_at?: string;
        primary_image_id: string | null;
        status: ReportStatus;
        ai_status: AiStatus;
        created_at: string;
      }>();

    if (error) {
      sendError(res, 500, 'REPORT_READ_FAILED', 'Unable to load report details.');
      return;
    }

    if (!row) {
      sendError(res, 404, 'REPORT_NOT_FOUND', 'Report was not found.');
      return;
    }

    const isOwner = row.user_id === user.id;
    const isPublicActive = row.status === 'active' || row.status === 'potential_match';

    if (!isOwner && !isPublicActive) {
      sendError(res, 403, 'FORBIDDEN', 'You do not have permission to view this report.');
      return;
    }

    let clueCount: number | undefined;
    if (isOwner) {
      const fkColumn = type === 'lost' ? 'lost_report_id' : 'found_report_id';
      const { data: clueRow } = await admin
        .from('private_verification_data')
        .select('clue_count')
        .eq(fkColumn, row.id)
        .eq('user_id', user.id)
        .maybeSingle<{ clue_count: number }>();
      clueCount = clueRow?.clue_count ?? 0;
    }

    const signedImageUrl = await createSignedReadUrlForImageId(admin, row.primary_image_id, 120);

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      report: toSafeReportDto({
        reportType: type,
        row,
        callerUserId: user.id,
        signedImageUrl,
        clueCount,
      }),
    });
  };
}

export default createReportDetailHandler();
