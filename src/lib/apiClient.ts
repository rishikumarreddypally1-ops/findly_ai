import { getSupabaseClient } from './supabaseClient';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

interface ErrorResponseShape {
  error?: {
    code?: string;
    message?: string;
  };
}

export async function apiRequest<TResponse>(
  path: string,
  options: RequestInit = {},
): Promise<TResponse> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new ApiClientError(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.',
      503,
      'SUPABASE_NOT_CONFIGURED',
    );
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new ApiClientError('You must be signed in to perform this action.', 401, 'UNAUTHORIZED');
  }

  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errShape = (parsed ?? {}) as ErrorResponseShape;
    const message =
      errShape.error?.message ?? `Request failed with status ${response.status}`;
    const code = errShape.error?.code ?? 'REQUEST_FAILED';
    throw new ApiClientError(message, response.status, code);
  }

  return parsed as TResponse;
}
