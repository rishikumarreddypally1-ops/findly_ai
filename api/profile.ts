import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { updateProfileSchema } from '../src/schemas/profile.js';
import type { ProfileRow } from '../src/types/database.js';
import { requireAuthUser } from './_lib/auth.js';
import { parseJsonBody, requireMethod, sendError, sendValidationError } from './_lib/http.js';
import { toSafeProfileDto } from './_lib/projections.js';
import { getSupabaseAdmin } from './_lib/supabaseAdmin.js';

export function createProfileHandler(deps?: { adminClient?: SupabaseClient }) {
  return async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
    if (!requireMethod(req, res, ['GET', 'PATCH'])) {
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

    if (req.method === 'GET') {
      const { data: existing, error } = await admin
        .from('profiles')
        .select('id, email, full_name, campus_id, avatar_url, role, created_at, updated_at')
        .eq('id', user.id)
        .maybeSingle<ProfileRow>();

      if (error) {
        sendError(res, 500, 'PROFILE_READ_FAILED', 'Unable to load your profile.');
        return;
      }

      if (existing) {
        res.status(200).json({ profile: toSafeProfileDto(existing) });
        return;
      }

      const { data: created, error: createError } = await admin
        .from('profiles')
        .insert({ id: user.id, email: user.email, role: 'user' })
        .select('id, email, full_name, campus_id, avatar_url, role, created_at, updated_at')
        .single<ProfileRow>();

      if (createError || !created) {
        sendError(res, 500, 'PROFILE_INIT_FAILED', 'Unable to initialize your profile.');
        return;
      }

      res.status(200).json({ profile: toSafeProfileDto(created) });
      return;
    }

    // PATCH: strictly allow only fullName, campusId, avatarUrl (schema uses .strict())
    const body = parseJsonBody(req);
    if (body === null) {
      sendError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
      return;
    }

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    const { fullName, campusId, avatarUrl } = parsed.data;
    const { data: updated, error: updateError } = await admin
      .from('profiles')
      .update({
        full_name: fullName,
        campus_id: campusId,
        avatar_url: avatarUrl,
      })
      .eq('id', user.id)
      .select('id, email, full_name, campus_id, avatar_url, role, created_at, updated_at')
      .single<ProfileRow>();

    if (updateError || !updated) {
      sendError(res, 500, 'PROFILE_UPDATE_FAILED', 'Unable to update your profile.');
      return;
    }

    res.status(200).json({ profile: toSafeProfileDto(updated) });
  };
}

export default createProfileHandler();
