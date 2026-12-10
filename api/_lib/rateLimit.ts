import type { SupabaseClient } from '@supabase/supabase-js';

export async function enforceRateLimit(
  admin: SupabaseClient,
  bucketKey: string,
  windowSeconds: number,
  maxRequests: number,
): Promise<boolean> {
  const { data, error } = await admin.rpc('consume_rate_limit', {
    p_bucket_key: bucketKey,
    p_window_seconds: windowSeconds,
    p_max_requests: maxRequests,
  });

  if (error) {
    throw new Error(`Rate limit check failed: ${error.message}`);
  }

  return Boolean(data);
}
