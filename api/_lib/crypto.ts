import crypto from 'node:crypto';
import type { PrivateClueInput } from '../../src/schemas/report.js';
import { getPrivateCryptoConfig } from './env.js';

export interface EncryptedClueRecord {
  id: string;
  mode: 'exact_secret' | 'descriptive_detail';
  prompt_ciphertext: string;
  answer_hmac: string | null;
  answer_ciphertext: string | null;
  key_version: number;
}

export interface PreparedPrivateClues {
  payload: EncryptedClueRecord[];
  hasExactClues: boolean;
  hasDescriptiveClues: boolean;
  clueCount: number;
}

export function normalizePrivateAnswer(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[.,!?'""`\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function encryptPrivateText(plaintext: string, encryptionKey: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptPrivateText(encoded: string, encryptionKey: Buffer): string {
  const parts = encoded.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const [ivPart, tagPart, dataPart] = parts as [string, string, string];
  const iv = Buffer.from(ivPart, 'base64url');
  const authTag = Buffer.from(tagPart, 'base64url');
  const ciphertext = Buffer.from(dataPart, 'base64url');

  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function hmacNormalizedAnswer(
  clueId: string,
  normalizedAnswer: string,
  hmacPepper: string,
): string {
  return crypto
    .createHmac('sha256', hmacPepper)
    .update(`${clueId}:${normalizedAnswer}`, 'utf8')
    .digest('hex');
}

export function preparePrivateCluesPayload(
  clues: readonly PrivateClueInput[],
  cryptoConfig?: { encryptionKey: Buffer; hmacPepper: string },
): PreparedPrivateClues {
  if (clues.length === 0) {
    return {
      payload: [],
      hasExactClues: false,
      hasDescriptiveClues: false,
      clueCount: 0,
    };
  }

  const { encryptionKey, hmacPepper } = cryptoConfig ?? getPrivateCryptoConfig();
  let hasExactClues = false;
  let hasDescriptiveClues = false;

  const payload: EncryptedClueRecord[] = clues.map((clue) => {
    const clueId = crypto.randomUUID();
    const normalized = normalizePrivateAnswer(clue.answer);
    if (!normalized) {
      throw new Error('Verification answer must contain valid alphanumeric text.');
    }

    const promptCiphertext = encryptPrivateText(clue.prompt.trim(), encryptionKey);

    if (clue.mode === 'exact_secret') {
      hasExactClues = true;
      return {
        id: clueId,
        mode: 'exact_secret',
        prompt_ciphertext: promptCiphertext,
        answer_hmac: hmacNormalizedAnswer(clueId, normalized, hmacPepper),
        answer_ciphertext: null,
        key_version: 1,
      };
    }

    hasDescriptiveClues = true;
    return {
      id: clueId,
      mode: 'descriptive_detail',
      prompt_ciphertext: promptCiphertext,
      answer_hmac: null,
      answer_ciphertext: encryptPrivateText(normalized, encryptionKey),
      key_version: 1,
    };
  });

  return {
    payload,
    hasExactClues,
    hasDescriptiveClues,
    clueCount: payload.length,
  };
}

export function computeReportContentHash(fields: {
  reportType: 'lost' | 'found';
  title: string;
  categoryId: string;
  description: string;
  visibleTraits: string | null;
  itemCondition?: string | null;
  locationId: string;
  occurredAt: string;
  imageUploadId: string | null;
}): string {
  const canonical = JSON.stringify({
    reportType: fields.reportType,
    title: fields.title.trim().toLowerCase(),
    categoryId: fields.categoryId,
    description: fields.description.trim().toLowerCase(),
    visibleTraits: fields.visibleTraits?.trim().toLowerCase() ?? null,
    itemCondition: fields.itemCondition?.trim().toLowerCase() ?? null,
    locationId: fields.locationId,
    occurredAt: fields.occurredAt,
    imageUploadId: fields.imageUploadId,
  });

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}
