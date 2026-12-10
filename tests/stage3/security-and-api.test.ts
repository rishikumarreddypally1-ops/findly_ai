import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import {
  decryptPrivateText,
  preparePrivateCluesPayload,
} from '../../api/_lib/crypto.js';
import {
  ImageValidationError,
  inspectImageMagicBytes,
  verifyAndPrepareUploadedImage,
} from '../../api/_lib/images.js';
import { createSignedUrlHandler } from '../../api/images/signed-url.js';
import { createUploadUrlHandler } from '../../api/images/upload-url.js';
import { createProfileHandler } from '../../api/profile.js';
import { createReportDetailHandler } from '../../api/reports/[type]/[id].js';
import { createFoundReportHandler } from '../../api/reports/found.js';
import { createLostReportHandler } from '../../api/reports/lost.js';
import { createMyReportsHandler } from '../../api/reports/mine.js';
import { validateClientImageFile } from '../../src/lib/imageValidation.js';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;

  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as VercelResponse;

  return {
    res,
    getStatus: () => statusCode,
    getBody: <T = unknown>() => body as T,
    getHeaders: () => headers,
  };
}

function createMockReq(options: {
  method: string;
  token?: string;
  body?: unknown;
  query?: Record<string, string>;
}): VercelRequest {
  return {
    method: options.method,
    headers: options.token ? { authorization: `Bearer ${options.token}` } : {},
    body: options.body,
    query: options.query ?? {},
  } as unknown as VercelRequest;
}

const TEST_CRYPTO = {
  encryptionKey: crypto.randomBytes(32),
  hmacPepper: 'test-pepper-at-least-16-chars',
};

describe('Image validation & MIME spoofing protection', () => {
  it('rejects oversized, empty, and unsupported client image files', () => {
    const emptyFile = new File([], 'empty.jpg', { type: 'image/jpeg' });
    expect(validateClientImageFile(emptyFile).valid).toBe(false);

    const svgFile = new File(['<svg></svg>'], 'evil.svg', { type: 'image/svg+xml' });
    expect(validateClientImageFile(svgFile).valid).toBe(false);

    const bigBytes = new Uint8Array(5 * 1024 * 1024 + 1);
    const bigFile = new File([bigBytes], 'huge.png', { type: 'image/png' });
    expect(validateClientImageFile(bigFile).valid).toBe(false);

    const okFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'bag.jpg', {
      type: 'image/jpeg',
    });
    expect(validateClientImageFile(okFile)).toEqual({
      valid: true,
      extension: 'jpg',
      mimeType: 'image/jpeg',
    });
  });

  it('detects true JPEG/PNG/WebP signatures and rejects spoofed MIME content', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const spoofedHtmlAsJpg = new TextEncoder().encode('<html onload=alert(1)></html>');

    expect(inspectImageMagicBytes(jpeg)).toBe('image/jpeg');
    expect(inspectImageMagicBytes(png)).toBe('image/png');
    expect(inspectImageMagicBytes(webp)).toBe('image/webp');
    expect(inspectImageMagicBytes(spoofedHtmlAsJpg)).toBeNull();
  });

  it('deletes spoofed storage object and marks image_uploads rejected', async () => {
    const removedPaths: string[] = [];
    let updatedStatus: string | null = null;

    const fakeAdmin = {
      from(table: string) {
        if (table === 'image_uploads') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: '11111111-1111-4111-8111-111111111111',
                    user_id: 'user-a',
                    bucket_id: 'item-images',
                    storage_path: 'user-a/lost/fake.jpg',
                    report_type: 'lost',
                    lost_report_id: null,
                    found_report_id: null,
                    status: 'pending_validation',
                    expires_at: new Date(Date.now() + 60_000).toISOString(),
                  },
                  error: null,
                }),
              }),
            }),
            update: (patch: { status: string }) => {
              updatedStatus = patch.status;
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
      storage: {
        from: () => ({
          download: async () => ({
            data: new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>']),
            error: null,
          }),
          remove: async (paths: string[]) => {
            removedPaths.push(...paths);
            return { error: null };
          },
        }),
      },
    } as unknown as SupabaseClient;

    await expect(
      verifyAndPrepareUploadedImage(fakeAdmin, {
        uploadId: '11111111-1111-4111-8111-111111111111',
        callerUserId: 'user-a',
        reportType: 'lost',
      }),
    ).rejects.toThrowError(ImageValidationError);

    expect(removedPaths).toEqual(['user-a/lost/fake.jpg']);
    expect(updatedStatus).toBe('rejected');
  });

  it('blocks cross-user attachment of another user upload reservation', async () => {
    const fakeAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: '11111111-1111-4111-8111-111111111111',
                user_id: 'user-a',
                bucket_id: 'item-images',
                storage_path: 'user-a/lost/ok.jpg',
                report_type: 'lost',
                lost_report_id: null,
                found_report_id: null,
                status: 'pending_validation',
                expires_at: new Date(Date.now() + 60_000).toISOString(),
              },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await expect(
      verifyAndPrepareUploadedImage(fakeAdmin, {
        uploadId: '11111111-1111-4111-8111-111111111111',
        callerUserId: 'user-b',
        reportType: 'lost',
      }),
    ).rejects.toMatchObject({ status: 403, code: 'UPLOAD_FORBIDDEN' });
  });
});

describe('Private verification clue cryptography', () => {
  it('never stores plaintext prompts or answers in clues_payload', () => {
    const secretPrompt = 'What sticker is inside the front zipper pocket?';
    const secretAnswer = 'Blue Dinosaur Sticker!';
    const exactCode = '9482';

    const prepared = preparePrivateCluesPayload(
      [
        { mode: 'descriptive_detail', prompt: secretPrompt, answer: secretAnswer },
        { mode: 'exact_secret', prompt: 'Last 4 digits of IMEI?', answer: exactCode },
      ],
      TEST_CRYPTO,
    );

    const serialized = JSON.stringify(prepared.payload);
    expect(serialized).not.toContain(secretPrompt);
    expect(serialized).not.toContain('dinosaur');
    expect(serialized).not.toContain(exactCode);
    expect(prepared.hasExactClues).toBe(true);
    expect(prepared.hasDescriptiveClues).toBe(true);
    expect(prepared.clueCount).toBe(2);

    const first = prepared.payload[0]!;
    expect(decryptPrivateText(first.prompt_ciphertext, TEST_CRYPTO.encryptionKey)).toBe(
      secretPrompt,
    );
    expect(decryptPrivateText(first.answer_ciphertext!, TEST_CRYPTO.encryptionKey)).toBe(
      'blue dinosaur sticker',
    );
    expect(prepared.payload[1]!.answer_ciphertext).toBeNull();
    expect(prepared.payload[1]!.answer_hmac).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('API authentication, authorization, and field projection security', () => {
  const unauthAdmin = {
    auth: {
      getUser: async () => ({ data: { user: null }, error: new Error('Invalid token') }),
    },
  } as unknown as SupabaseClient;

  it('rejects unauthenticated and invalid-token requests across all Stage 3 endpoints', async () => {
    const endpoints = [
      { handler: createProfileHandler({ adminClient: unauthAdmin }), method: 'GET' },
      { handler: createUploadUrlHandler({ adminClient: unauthAdmin }), method: 'POST' },
      { handler: createSignedUrlHandler({ adminClient: unauthAdmin }), method: 'POST' },
      { handler: createLostReportHandler({ adminClient: unauthAdmin }), method: 'POST' },
      { handler: createFoundReportHandler({ adminClient: unauthAdmin }), method: 'POST' },
      { handler: createMyReportsHandler({ adminClient: unauthAdmin }), method: 'GET' },
      { handler: createReportDetailHandler({ adminClient: unauthAdmin }), method: 'GET' },
    ];

    for (const ep of endpoints) {
      const noHeader = createMockRes();
      await ep.handler(createMockReq({ method: ep.method }), noHeader.res);
      expect(noHeader.getStatus()).toBe(401);

      const badToken = createMockRes();
      await ep.handler(createMockReq({ method: ep.method, token: 'forged-jwt' }), badToken.res);
      expect(badToken.getStatus()).toBe(401);
    }
  });

  it('blocks privilege escalation attempts on PATCH /api/profile', async () => {
    const authedAdmin = {
      auth: {
        getUser: async () => ({
          data: { user: { id: 'user-a', email: 'student@campus.edu' } },
          error: null,
        }),
      },
    } as unknown as SupabaseClient;

    const handler = createProfileHandler({ adminClient: authedAdmin });
    const mockRes = createMockRes();
    await handler(
      createMockReq({
        method: 'PATCH',
        token: 'valid-jwt',
        body: { fullName: 'Alex', role: 'admin' },
      }),
      mockRes.res,
    );

    expect(mockRes.getStatus()).toBe(400);
    expect(mockRes.getBody<{ error: { code: string } }>().error.code).toBe('VALIDATION_ERROR');
  });

  it('creates lost report with private clue without ever exposing secret text in API output', async () => {
    const reportId = '22222222-2222-4222-8222-222222222222';
    const jobId = '33333333-3333-4333-8333-333333333333';
    const secretAnswer = 'Hidden neon green guitar pick';

    const fakeAdmin = {
      auth: {
        getUser: async () => ({
          data: { user: { id: 'user-a', email: 'owner@campus.edu' } },
          error: null,
        }),
      },
      rpc: async (fn: string) => {
        if (fn === 'consume_rate_limit') return { data: true, error: null };
        if (fn === 'create_lost_report_with_job') {
          return { data: [{ report_id: reportId, job_id: jobId }], error: null };
        }
        throw new Error(`Unexpected RPC ${fn}`);
      },
      from(table: string) {
        if (table === 'profiles') {
          return { upsert: async () => ({ error: null }) };
        }
        if (table === 'lost_reports') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: reportId,
                    user_id: 'user-a',
                    title: 'Dark Blue Nike Backpack',
                    category_id: 'bag',
                    description: 'Dark blue sports backpack left near reading room.',
                    visible_traits: 'White Swoosh logo',
                    location_id: 'library',
                    location_detail: '2nd floor',
                    last_seen_at: '2026-12-10T10:00:00.000Z',
                    primary_image_id: null,
                    status: 'active',
                    ai_status: 'pending',
                    created_at: '2026-12-10T12:00:00.000Z',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as unknown as SupabaseClient;

    const handler = createLostReportHandler({
      adminClient: fakeAdmin,
      cryptoConfig: TEST_CRYPTO,
    });
    const mockRes = createMockRes();

    await handler(
      createMockReq({
        method: 'POST',
        token: 'valid-jwt',
        body: {
          title: 'Dark Blue Nike Backpack',
          categoryId: 'bag',
          description: 'Dark blue sports backpack left near reading room.',
          lastSeenAt: '2026-12-10T10:00:00.000Z',
          locationId: 'library',
          locationDetail: '2nd floor',
          visibleTraits: 'White Swoosh logo',
          privateClues: [
            {
              mode: 'descriptive_detail',
              prompt: 'What small object is inside the front pocket?',
              answer: secretAnswer,
            },
          ],
        },
      }),
      mockRes.res,
    );

    expect(mockRes.getStatus()).toBe(201);
    const json = JSON.stringify(mockRes.getBody());
    expect(json).not.toContain(secretAnswer);
    expect(json).not.toContain('guitar pick');
    expect(mockRes.getBody<{ report: { hasPrivateClues: boolean; clueCount: number } }>().report)
      .toMatchObject({
        hasPrivateClues: true,
        clueCount: 1,
      });
  });

  it('blocks unauthorized cross-user access to closed reports and private images, and strips clue info for non-owners', async () => {
    const reportId = '44444444-4444-4444-8444-444444444444';

    const makeAdmin = (status: 'closed' | 'active') =>
      ({
        auth: {
          getUser: async () => ({
            data: { user: { id: 'user-b', email: 'other@campus.edu' } },
            error: null,
          }),
        },
        from(table: string) {
          if (table === 'lost_reports') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: reportId,
                      user_id: 'user-a',
                      title: 'Black Wallet',
                      category_id: 'wallet',
                      description: 'Leather bifold wallet lost near cafeteria.',
                      visible_traits: null,
                      location_id: 'cafeteria',
                      location_detail: null,
                      last_seen_at: '2026-12-10T09:00:00.000Z',
                      primary_image_id: '55555555-5555-4555-8555-555555555555',
                      status,
                      ai_status: 'pending',
                      created_at: '2026-12-10T10:00:00.000Z',
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === 'image_uploads') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      bucket_id: 'item-images',
                      storage_path: 'user-a/lost/wallet.jpg',
                      status: 'validated',
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table ${table}`);
        },
        storage: {
          from: () => ({
            createSignedUrl: async () => ({
              data: { signedUrl: 'https://signed.example/short-lived' },
              error: null,
            }),
          }),
        },
      }) as unknown as SupabaseClient;

    // 1. User B cannot view User A's closed report or its signed image
    const closedDetailRes = createMockRes();
    await createReportDetailHandler({ adminClient: makeAdmin('closed') })(
      createMockReq({
        method: 'GET',
        token: 'user-b-jwt',
        query: { type: 'lost', id: reportId },
      }),
      closedDetailRes.res,
    );
    expect(closedDetailRes.getStatus()).toBe(403);

    const closedImgRes = createMockRes();
    await createSignedUrlHandler({ adminClient: makeAdmin('closed') })(
      createMockReq({
        method: 'POST',
        token: 'user-b-jwt',
        body: { reportType: 'lost', reportId },
      }),
      closedImgRes.res,
    );
    expect(closedImgRes.getStatus()).toBe(403);

    // 2. When active, User B sees safe projection with zero clue metadata & isOwner=false
    const activeDetailRes = createMockRes();
    await createReportDetailHandler({ adminClient: makeAdmin('active') })(
      createMockReq({
        method: 'GET',
        token: 'user-b-jwt',
        query: { type: 'lost', id: reportId },
      }),
      activeDetailRes.res,
    );
    expect(activeDetailRes.getStatus()).toBe(200);
    const body = activeDetailRes.getBody<{
      report: { isOwner: boolean; hasPrivateClues?: boolean; clueCount?: number };
    }>();
    expect(body.report.isOwner).toBe(false);
    expect(body.report.hasPrivateClues).toBeUndefined();
    expect(body.report.clueCount).toBeUndefined();
  });

  it('ensures browser src/ code never references server-only secrets or api/_lib', () => {
    const srcDir = path.join(process.cwd(), 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) files.push(full);
      }
    };
    walk(srcDir);

    const forbiddenTokens = [
      'SUPABASE_SERVICE_ROLE_KEY',
      'PRIVATE_DATA_ENCRYPTION_KEY',
      'PRIVATE_DATA_HMAC_PEPPER',
      'HANDOVER_TOKEN_PEPPER',
      'GEMINI_API_KEY',
      'api/_lib',
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const token of forbiddenTokens) {
        expect(content).not.toContain(token);
      }
    }
  });
});
