import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSignedUrlHandler } from '../../api/images/signed-url.js';
import { createUploadUrlHandler } from '../../api/images/upload-url.js';
import { createProfileHandler } from '../../api/profile.js';
import { createReportDetailHandler } from '../../api/reports/[type]/[id].js';
import { createFoundReportHandler } from '../../api/reports/found.js';
import { createLostReportHandler } from '../../api/reports/lost.js';
import { createMyReportsHandler } from '../../api/reports/mine.js';

function loadEnvLocalIntoProcess() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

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

const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

const RUN_LIVE = process.env.RUN_LIVE_SUPABASE === '1';

describe.skipIf(!RUN_LIVE)('Live Mumbai Supabase API & Schema Integration', () => {
  let admin: ReturnType<typeof createClient>;
  let clientA: ReturnType<typeof createClient>;
  let clientB: ReturnType<typeof createClient>;
  let userAId = '';
  let userBId = '';
  let tokenA = '';
  let tokenB = '';
  const storagePathsToClean: string[] = [];

  beforeAll(async () => {
    loadEnvLocalIntoProcess();
    const url = process.env.VITE_SUPABASE_URL!;
    const pubKey = process.env.VITE_SUPABASE_ANON_KEY!;
    const secKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    admin = createClient(url, secKey, { auth: { persistSession: false, autoRefreshToken: false } });
    clientA = createClient(url, pubKey, { auth: { persistSession: false } });
    clientB = createClient(url, pubKey, { auth: { persistSession: false } });

    const ts = Date.now();
    const password = `LiveApi!${crypto.randomBytes(8).toString('hex')}`;
    const emailA = `findly.api.a.${ts}@example.com`;
    const emailB = `findly.api.b.${ts}@example.com`;

    const uA = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'API Live Owner' },
    });
    if (uA.error || !uA.data.user) throw uA.error ?? new Error('Failed to create User A');
    userAId = uA.data.user.id;

    const uB = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'API Live Finder' },
    });
    if (uB.error || !uB.data.user) throw uB.error ?? new Error('Failed to create User B');
    userBId = uB.data.user.id;

    const lA = await clientA.auth.signInWithPassword({ email: emailA, password });
    if (lA.error || !lA.data.session) throw lA.error ?? new Error('Login A failed');
    tokenA = lA.data.session.access_token;

    const lB = await clientB.auth.signInWithPassword({ email: emailB, password });
    if (lB.error || !lB.data.session) throw lB.error ?? new Error('Login B failed');
    tokenB = lB.data.session.access_token;
  }, 30_000);

  afterAll(async () => {
    if (!admin) return;
    if (storagePathsToClean.length > 0) {
      await admin.storage.from('item-images').remove(storagePathsToClean);
    }
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }, 30_000);

  it('verifies all 17 tables and 3 safe views exist in Mumbai Postgres', async () => {
    const tables = [
      'profiles',
      'campus_locations',
      'item_categories',
      'lost_reports',
      'found_reports',
      'image_uploads',
      'private_verification_data',
      'item_fingerprints',
      'matches',
      'verifications',
      'verification_attempts',
      'recovery_sessions',
      'recovery_events',
      'notifications',
      'background_jobs',
      'rate_limits',
      'audit_logs',
    ];

    for (const table of tables) {
      const { error } = await admin.from(table).select('*', { head: true, count: 'exact' });
      expect(error, `Expected table ${table} to exist`).toBeNull();
    }

    for (const view of ['public_profiles_view', 'safe_public_reports_view', 'safe_public_matches_view']) {
      const { error } = await clientA.from(view).select('*').limit(1);
      expect(error, `Expected safe view ${view} to be queryable by authenticated user`).toBeNull();
    }
  }, 20_000);

  it('verifies GET/PATCH /api/profile and blocks role escalation', async () => {
    const profileHandler = createProfileHandler();

    const getRes = createMockRes();
    await profileHandler(createMockReq({ method: 'GET', token: tokenA }), getRes.res);
    expect(getRes.getStatus()).toBe(200);
    expect(getRes.getBody<{ profile: { role: string } }>().profile.role).toBe('user');

    const patchRes = createMockRes();
    await profileHandler(
      createMockReq({
        method: 'PATCH',
        token: tokenA,
        body: { fullName: 'API Verified Student', campusId: 'STU-2026-99' },
      }),
      patchRes.res,
    );
    expect(patchRes.getStatus()).toBe(200);
    expect(patchRes.getBody<{ profile: { fullName: string; profileComplete: boolean } }>().profile)
      .toMatchObject({ fullName: 'API Verified Student', profileComplete: true });

    const escalateRes = createMockRes();
    await profileHandler(
      createMockReq({
        method: 'PATCH',
        token: tokenA,
        body: { fullName: 'Hacker', role: 'admin' },
      }),
      escalateRes.res,
    );
    expect(escalateRes.getStatus()).toBe(400);
  }, 20_000);

  it('verifies real image upload URL, MIME-spoof rejection, lost/found API creation, clue isolation & signed URLs', async () => {
    const uploadUrlHandler = createUploadUrlHandler();
    const signedUrlHandler = createSignedUrlHandler();
    const lostHandler = createLostReportHandler();
    const foundHandler = createFoundReportHandler();
    const mineHandler = createMyReportsHandler();
    const detailHandler = createReportDetailHandler();

    // 1. Reserve & upload a spoofed SVG disguised as .jpg -> rejected & deleted on submit
    const badReserveRes = createMockRes();
    await uploadUrlHandler(
      createMockReq({
        method: 'POST',
        token: tokenA,
        body: {
          reportType: 'lost',
          fileExt: 'jpg',
          declaredMimeType: 'image/jpeg',
          fileSizeBytes: 32,
        },
      }),
      badReserveRes.res,
    );
    expect(badReserveRes.getStatus()).toBe(200);
    const badReserve = badReserveRes.getBody<{ uploadId: string; path: string; token: string }>();
    storagePathsToClean.push(badReserve.path);

    const { error: badPutErr } = await clientA.storage
      .from('item-images')
      .uploadToSignedUrl(
        badReserve.path,
        badReserve.token,
        new Blob(['<svg></svg>'], { type: 'image/jpeg' }),
        {
          contentType: 'image/jpeg',
        },
      );
    expect(badPutErr).toBeNull();

    const spoofReportRes = createMockRes();
    await lostHandler(
      createMockReq({
        method: 'POST',
        token: tokenA,
        body: {
          title: 'Spoofed Photo Test',
          categoryId: 'bag',
          description: 'Testing magic byte rejection on live storage.',
          lastSeenAt: new Date().toISOString(),
          locationId: 'library',
          imageUploadId: badReserve.uploadId,
          privateClues: [],
        },
      }),
      spoofReportRes.res,
    );
    expect(spoofReportRes.getStatus()).toBe(400);

    // 2. Reserve & upload valid PNG -> create Lost Report with encrypted private clue
    const goodReserveRes = createMockRes();
    await uploadUrlHandler(
      createMockReq({
        method: 'POST',
        token: tokenA,
        body: {
          reportType: 'lost',
          fileExt: 'png',
          declaredMimeType: 'image/png',
          fileSizeBytes: TINY_PNG.length,
        },
      }),
      goodReserveRes.res,
    );
    expect(goodReserveRes.getStatus()).toBe(200);
    const goodReserve = goodReserveRes.getBody<{ uploadId: string; path: string; token: string }>();
    storagePathsToClean.push(goodReserve.path);

    const { error: goodPutErr } = await clientA.storage
      .from('item-images')
      .uploadToSignedUrl(
        goodReserve.path,
        goodReserve.token,
        new Blob([TINY_PNG], { type: 'image/png' }),
        {
          contentType: 'image/png',
        },
      );
    expect(goodPutErr).toBeNull();

    const secretClueText = 'StickerOfRocketInsideZipper';
    const lostRes = createMockRes();
    await lostHandler(
      createMockReq({
        method: 'POST',
        token: tokenA,
        body: {
          title: 'Live API Dark Blue Backpack',
          categoryId: 'bag',
          description: 'Dark blue backpack with white logo left near reading desk.',
          lastSeenAt: new Date().toISOString(),
          locationId: 'library',
          locationDetail: '2nd floor',
          visibleTraits: 'White swoosh',
          imageUploadId: goodReserve.uploadId,
          privateClues: [
            {
              mode: 'descriptive_detail',
              prompt: 'What sticker is inside the front pocket?',
              answer: secretClueText,
            },
          ],
        },
      }),
      lostRes.res,
    );
    expect(lostRes.getStatus()).toBe(201);
    const lostBody = lostRes.getBody<{
      report: { id: string; imageUrl: string | null; clueCount: number };
      jobQueued: boolean;
    }>();
    expect(lostBody.jobQueued).toBe(true);
    expect(lostBody.report.clueCount).toBe(1);
    expect(lostBody.report.imageUrl).toBeTruthy();
    expect(JSON.stringify(lostBody)).not.toContain(secretClueText);

    // 3. Verify User B creates Found Report via API
    const foundRes = createMockRes();
    await foundHandler(
      createMockReq({
        method: 'POST',
        token: tokenB,
        body: {
          title: 'Live API Blue Sports Bag',
          categoryId: 'bag',
          description: 'Blue sports backpack found near library stairs.',
          foundAt: new Date().toISOString(),
          locationId: 'library',
          itemCondition: 'Good',
          privateClues: [
            {
              mode: 'exact_secret',
              prompt: 'Keychain color on inner clip?',
              answer: 'Silver',
            },
          ],
        },
      }),
      foundRes.res,
    );
    expect(foundRes.getStatus()).toBe(201);
    expect(JSON.stringify(foundRes.getBody())).not.toContain('Silver');

    // 4. Verify User A /api/reports/mine & User B /api/reports/lost/[id] projection strips clues
    const mineRes = createMockRes();
    await mineHandler(createMockReq({ method: 'GET', token: tokenA }), mineRes.res);
    expect(mineRes.getStatus()).toBe(200);
    expect(mineRes.getBody<{ lost: unknown[] }>().lost.length).toBeGreaterThanOrEqual(1);

    const detailByBRes = createMockRes();
    await detailHandler(
      createMockReq({
        method: 'GET',
        token: tokenB,
        query: { type: 'lost', id: lostBody.report.id },
      }),
      detailByBRes.res,
    );
    expect(detailByBRes.getStatus()).toBe(200);
    const detailB = detailByBRes.getBody<{
      report: { isOwner: boolean; clueCount?: number; hasPrivateClues?: boolean };
    }>();
    expect(detailB.report.isOwner).toBe(false);
    expect(detailB.report.clueCount).toBeUndefined();
    expect(detailB.report.hasPrivateClues).toBeUndefined();

    // 5. Authorized signed URL endpoint returns working image URL
    const signedRes = createMockRes();
    await signedUrlHandler(
      createMockReq({
        method: 'POST',
        token: tokenB,
        body: { reportType: 'lost', reportId: lostBody.report.id },
      }),
      signedRes.res,
    );
    expect(signedRes.getStatus()).toBe(200);
    const imgFetch = await fetch(signedRes.getBody<{ signedUrl: string }>().signedUrl);
    expect(imgFetch.status).toBe(200);
  }, 30_000);
});
