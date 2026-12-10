import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getPublicEnvStatus } from './env';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return getPublicEnvStatus().supabaseConfigured;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) {
    return cachedClient;
  }

  const { supabaseUrl, supabaseAnonKey } = getPublicEnvStatus();
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return cachedClient;
}
