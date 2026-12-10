import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerSupabaseConfig } from './env.js';

let cachedAdminClient: SupabaseClient | null = null;

/**
 * Server-only Supabase Admin client using `service_role`.
 * NEVER import this file in `src/` browser code.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdminClient) {
    return cachedAdminClient;
  }

  const { supabaseUrl, serviceRoleKey } = getServerSupabaseConfig();
  cachedAdminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedAdminClient;
}
