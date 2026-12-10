import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ServerConfigError } from './env.js';
import { sendError } from './http.js';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
}

export function extractBearerToken(req: VercelRequest): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') {
    return null;
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}

export async function requireAuthUser(
  req: VercelRequest,
  res: VercelResponse,
  adminClient?: SupabaseClient,
): Promise<AuthenticatedUser | null> {
  const token = extractBearerToken(req);
  if (!token) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication token is required.');
    return null;
  }

  let client: SupabaseClient;
  try {
    client = adminClient ?? getSupabaseAdmin();
  } catch (err) {
    if (err instanceof ServerConfigError) {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', err.message);
      return null;
    }
    sendError(res, 500, 'INTERNAL_ERROR', 'Unable to initialize authentication service.');
    return null;
  }

  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) {
    sendError(res, 401, 'INVALID_SESSION', 'Invalid or expired session. Please sign in again.');
    return null;
  }

  return {
    id: data.user.id,
    email: data.user.email ?? '',
  };
}
