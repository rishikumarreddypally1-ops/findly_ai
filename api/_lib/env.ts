export class ServerConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServerConfigError';
  }
}

export interface ServerSupabaseConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
}

export function getServerSupabaseConfig(): ServerSupabaseConfig {
  const supabaseUrl = (
    process.env.SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    ''
  ).trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new ServerConfigError(
      'Server database configuration is incomplete. Check server environment variables.',
    );
  }

  return { supabaseUrl, serviceRoleKey };
}

export function getPrivateCryptoConfig(): {
  encryptionKey: Buffer;
  hmacPepper: string;
} {
  const rawEncKey = (process.env.PRIVATE_DATA_ENCRYPTION_KEY ?? '').trim();
  const hmacPepper = (process.env.PRIVATE_DATA_HMAC_PEPPER ?? '').trim();

  if (rawEncKey.length < 32 || hmacPepper.length < 16) {
    throw new ServerConfigError(
      'Private verification encryption keys are not configured on the server.',
    );
  }

  // Accept 64-char hex, 44-char base64, or derive a fixed 32-byte key from a >=32 char secret
  let encryptionKey: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(rawEncKey)) {
    encryptionKey = Buffer.from(rawEncKey, 'hex');
  } else {
    const b64 = Buffer.from(rawEncKey, 'base64');
    if (b64.length === 32) {
      encryptionKey = b64;
    } else {
      throw new ServerConfigError(
        'PRIVATE_DATA_ENCRYPTION_KEY must be a 32-byte hex (64 chars) or base64 key.',
      );
    }
  }

  return { encryptionKey, hmacPepper };
}
