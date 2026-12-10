import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AiStatus } from '../../src/types/database.js';
import type { ReportStatus } from '../../src/types/domain.js';
import { requireAuthUser } from '../_lib/auth.js';
import { requireMethod, sendError } from '../_lib/http.js';
import { createSignedReadUrlForImageId } from '../_lib/images.js';
import { toSafeReportDto } from '../_lib/projections.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

interface LostRow {
  id: string;
  user_id: string;
  title: string;
  category_id: string;
  description: string;
  visible_traits: string | null;
  location_id: string;
  location_detail: string | null;
  last_seen_at: string;
  primary_image_id: string | null;
  status: ReportStatus;
  ai_status: AiStatus;
  created_at: string;
}

interface FoundRow {
  id: string;
  user_id: string;
  title: string;
  category_id: string;
  description: string;
  visible_traits: string | null;
  item_condition: string | null;
  location_id: string;
  location_detail: string | null;
  found_at: string;
  primary_image_id: string | null;
  status: ReportStatus;
  ai_status: AiStatus;
  created_at: string;
}

interface ClueCountRow {
  lost_report_id: string | null;
  found_report_id: string | null;
  clue_count: number;
}

export function createMyReportsHandler(deps?: { adminClient?: SupabaseClient }) {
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

    const [lostRes, foundRes, clueCountRes] = await Promise.all([
      admin
        .from('lost_reports')
        .select(
          'id, user_id, title, category_id, description, visible_traits, location_id, location_detail, last_seen_at, primary_image_id, status, ai_status, created_at',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      admin
        .from('found_reports')
        .select(
          'id, user_id, title, category_id, description, visible_traits, item_condition, location_id, location_detail, found_at, primary_image_id, status, ai_status, created_at',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      admin
        .from('private_verification_data')
        .select('lost_report_id, found_report_id, clue_count')
        .eq('user_id', user.id),
    ]);

    if (lostRes.error || foundRes.error || clueCountRes.error) {
      sendError(res, 500, 'REPORTS_READ_FAILED', 'Unable to load your reports.');
      return;
    }

    const clueCountMap = new Map<string, number>();
    for (const c of (clueCountRes.data ?? []) as ClueCountRow[]) {
      if (c.lost_report_id) clueCountMap.set(`lost:${c.lost_report_id}`, c.clue_count);
      if (c.found_report_id) clueCountMap.set(`found:${c.found_report_id}`, c.clue_count);
    }

    const lostRows = (lostRes.data ?? []) as LostRow[];
    const foundRows = (foundRes.data ?? []) as FoundRow[];

    const [lost, found] = await Promise.all([
      Promise.all(
        lostRows.map(async (row) => {
          const signedImageUrl = await createSignedReadUrlForImageId(
            admin,
            row.primary_image_id,
            120,
          );
          return toSafeReportDto({
            reportType: 'lost',
            row,
            callerUserId: user.id,
            signedImageUrl,
            clueCount: clueCountMap.get(`lost:${row.id}`) ?? 0,
          });
        }),
      ),
      Promise.all(
        foundRows.map(async (row) => {
          const signedImageUrl = await createSignedReadUrlForImageId(
            admin,
            row.primary_image_id,
            120,
          );
          return toSafeReportDto({
            reportType: 'found',
            row,
            callerUserId: user.id,
            signedImageUrl,
            clueCount: clueCountMap.get(`found:${row.id}`) ?? 0,
          });
        }),
      ),
    ]);

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ lost, found });
  };
}

export default createMyReportsHandler();
