/**
 * Client-safe environment helper.
 * Reads ONLY public `VITE_*` variables. Never reference server secrets here.
 */
export interface PublicEnvConfig {
  supabaseConfigured: boolean;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
}

export function getPublicEnvStatus(): PublicEnvConfig {
  const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  const supabaseUrl = rawUrl && rawUrl.length > 0 ? rawUrl : null;
  const supabaseAnonKey = rawKey && rawKey.length > 0 ? rawKey : null;

  return {
    supabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
    supabaseUrl,
    supabaseAnonKey,
  };
}
