import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createLostReportSchema } from '../../src/schemas/report.js';
import type { AiStatus } from '../../src/types/database.js';
import type { ReportStatus } from '../../src/types/domain.js';
import { requireAuthUser } from '../_lib/auth.js';
import { computeReportContentHash, preparePrivateCluesPayload } from '../_lib/crypto.js';
import { ServerConfigError } from '../_lib/env.js';
import { parseJsonBody, requireMethod, sendError, sendValidationError } from '../_lib/http.js';
import {
  createSignedReadUrlForImageId,
  ImageValidationError,
  verifyAndPrepareUploadedImage,
} from '../_lib/images.js';
import { toSafeReportDto } from '../_lib/projections.js';
import { enforceRateLimit } from '../_lib/rateLimit.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export function createLostReportHandler(deps?: {
  adminClient?: SupabaseClient;
  cryptoConfig?: { encryptionKey: Buffer; hmacPepper: string };
}) {
  return async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
    if (!requireMethod(req, res, ['POST'])) {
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

    const body = parseJsonBody(req);
    if (body === null) {
      sendError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
      return;
    }

    const parsed = createLostReportSchema.safeParse(body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const allowed = await enforceRateLimit(admin, `report_create:${user.id}`, 300, 10);
      if (!allowed) {
        sendError(
          res,
          429,
          'RATE_LIMITED',
          'Too many reports submitted recently. Please wait a few minutes.',
        );
        return;
      }
    } catch {
      sendError(res, 500, 'RATE_LIMIT_ERROR', 'Unable to verify request rate limit.');
      return;
    }

    const input = parsed.data;
    let preparedClues;
    try {
      preparedClues = preparePrivateCluesPayload(input.privateClues, deps?.cryptoConfig);
    } catch (err) {
      if (err instanceof ServerConfigError) {
        sendError(res, 503, 'CRYPTO_NOT_CONFIGURED', err.message);
        return;
      }
      sendError(
        res,
        400,
        'INVALID_CLUE',
        err instanceof Error ? err.message : 'Invalid private verification clue.',
      );
      return;
    }

    let validatedImage: {
      uploadId: string;
      detectedMimeType: string;
      sha256Checksum: string;
    } | null = null;

    if (input.imageUploadId) {
      try {
        validatedImage = await verifyAndPrepareUploadedImage(admin, {
          uploadId: input.imageUploadId,
          callerUserId: user.id,
          reportType: 'lost',
        });
      } catch (err) {
        if (err instanceof ImageValidationError) {
          sendError(res, err.status, err.code, err.message);
          return;
        }
        sendError(res, 500, 'IMAGE_VERIFICATION_FAILED', 'Unable to verify uploaded image.');
        return;
      }
    }

    // Ensure profile exists before FK write
    await admin
      .from('profiles')
      .upsert({ id: user.id, email: user.email, role: 'user' }, { onConflict: 'id', ignoreDuplicates: true });

    const contentHash = computeReportContentHash({
      reportType: 'lost',
      title: input.title,
      categoryId: input.categoryId,
      description: input.description,
      visibleTraits: input.visibleTraits,
      locationId: input.locationId,
      occurredAt: input.lastSeenAt,
      imageUploadId: validatedImage?.uploadId ?? null,
    });

    const { data: rpcResult, error: rpcError } = await admin.rpc('create_lost_report_with_job', {
      p_user_id: user.id,
      p_title: input.title,
      p_category_id: input.categoryId,
      p_description: input.description,
      p_visible_traits: input.visibleTraits,
      p_location_id: input.locationId,
      p_location_detail: input.locationDetail,
      p_last_seen_at: input.lastSeenAt,
      p_content_hash: contentHash,
      p_image_upload_id: validatedImage?.uploadId ?? null,
      p_detected_mime_type: validatedImage?.detectedMimeType ?? null,
      p_sha256_checksum: validatedImage?.sha256Checksum ?? null,
      p_clues_payload: preparedClues.payload,
      p_has_exact_clues: preparedClues.hasExactClues,
      p_has_descriptive_clues: preparedClues.hasDescriptiveClues,
      p_clue_count: preparedClues.clueCount,
    });

    const createdRow = Array.isArray(rpcResult) ? rpcResult[0] : rpcResult;
    if (rpcError || !createdRow?.report_id) {
      sendError(res, 500, 'REPORT_CREATE_FAILED', 'Unable to save lost report.');
      return;
    }

    const { data: reportRow, error: fetchError } = await admin
      .from('lost_reports')
      .select(
        'id, user_id, title, category_id, description, visible_traits, location_id, location_detail, last_seen_at, primary_image_id, status, ai_status, created_at',
      )
      .eq('id', createdRow.report_id)
      .single<{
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
      }>();

    if (fetchError || !reportRow) {
      sendError(res, 500, 'REPORT_READ_FAILED', 'Lost report created but could not be loaded.');
      return;
    }

    const signedImageUrl = await createSignedReadUrlForImageId(
      admin,
      reportRow.primary_image_id,
      120,
    );

    res.status(201).json({
      report: toSafeReportDto({
        reportType: 'lost',
        row: reportRow,
        callerUserId: user.id,
        signedImageUrl,
        clueCount: preparedClues.clueCount,
      }),
      jobQueued: Boolean(createdRow.job_id),
    });
  };
}

export default createLostReportHandler();
