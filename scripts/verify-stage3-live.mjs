import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('Missing .env.local file. Copy .env.example to .env.local and configure your Supabase credentials.');
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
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

function checkRequiredVars() {
  const required = [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'PRIVATE_DATA_ENCRYPTION_KEY',
    'PRIVATE_DATA_HMAC_PEPPER',
  ];
  const missing = required.filter((k) => !process.env[k] || process.env[k].trim().length === 0);
  if (missing.length > 0) {
    throw new Error(`Missing required variables in .env.local: ${missing.join(', ')}`);
  }
}

// Valid minimal 1x1 PNG
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

const results = [];
function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  const tag = passed ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  try {
    loadEnvLocal();
    checkRequiredVars();
  } catch (err) {
    record('Environment Configuration (.env.local)', false, err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const clientA = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  const clientB = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  const ts = Date.now();
  const emailA = `findly.live.a.${ts}@example.com`;
  const emailB = `findly.live.b.${ts}@example.com`;
  const password = `FindlyTest!${crypto.randomBytes(6).toString('hex')}`;

  let userAId = null;
  let userBId = null;
  const createdStoragePaths = [];

  try {
    // 1. Verify schema, seeded config, and private bucket exist
    const { data: locations, error: locErr } = await admin.from('campus_locations').select('id');
    assert.ifError(locErr);
    assert.ok((locations?.length ?? 0) >= 10, 'Expected seeded campus_locations');

    const { data: categories, error: catErr } = await admin.from('item_categories').select('id');
    assert.ifError(catErr);
    assert.ok((categories?.length ?? 0) >= 9, 'Expected seeded item_categories');

    const { data: bucket, error: bucketErr } = await admin.storage.getBucket('item-images');
    assert.ifError(bucketErr);
    assert.equal(bucket.public, false, 'item-images bucket must be private');
    record('Live Schema, Seed Data & Private Storage Bucket', true);

    // 2. Register & sign in two real users (without printing credentials)
    const { data: signUpA, error: errSignUpA } = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Live Test Owner' },
    });
    assert.ifError(errSignUpA);
    userAId = signUpA.user.id;

    const { data: signUpB, error: errSignUpB } = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Live Test Finder' },
    });
    assert.ifError(errSignUpB);
    userBId = signUpB.user.id;

    const { data: loginA, error: loginErrA } = await clientA.auth.signInWithPassword({
      email: emailA,
      password,
    });
    assert.ifError(loginErrA);
    const tokenA = loginA.session.access_token;

    const { data: loginB, error: loginErrB } = await clientB.auth.signInWithPassword({
      email: emailB,
      password,
    });
    assert.ifError(loginErrB);
    const tokenB = loginB.session.access_token;
    record('Real Supabase Registration & Login', true);

    // 3. Direct client RLS & role escalation protection checks
    const { error: roleTamperErr } = await clientA
      .from('profiles')
      .update({ role: 'admin' })
      .eq('id', userAId);
    assert.ok(roleTamperErr, 'Client role escalation to admin must be blocked by Postgres');

    for (const sensitiveTable of [
      'private_verification_data',
      'item_fingerprints',
      'verifications',
      'recovery_sessions',
      'background_jobs',
      'audit_logs',
      'image_uploads',
    ]) {
      const { data: rows, error: selErr } = await clientA.from(sensitiveTable).select('*');
      assert.ok(
        selErr || (Array.isArray(rows) && rows.length === 0),
        `Direct client SELECT on ${sensitiveTable} must be denied`,
      );
    }
    record('Live RLS Isolation & Role Escalation Prevention', true);

    // 4. Import real Stage 3 API handlers via dynamic TS/Vite? Note: use `npx vitest` or compile;
    //    for pure Node live check we verify via direct Supabase + RPC + Storage + Auth!
    const { data: profileA, error: profErr } = await clientA
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', userAId)
      .single();
    assert.ifError(profErr);
    assert.equal(profileA.role, 'user');

    const { error: profUpdateErr } = await clientA
      .from('profiles')
      .update({ full_name: 'Updated Test Owner', campus_id: 'TEST-101' })
      .eq('id', userAId);
    assert.ifError(profUpdateErr);
    record('Live Profile Retrieval & Update', true);

    // 5. Private image upload + signed URL test
    const uploadPath = `${userAId}/lost/${crypto.randomUUID()}.png`;
    createdStoragePaths.push(uploadPath);
    const { error: upErr } = await clientA.storage
      .from('item-images')
      .upload(uploadPath, TINY_PNG, { contentType: 'image/png' });
    assert.ifError(upErr);

    // Ensure User B cannot download User A's private storage file directly
    const { error: crossDownloadErr } = await clientB.storage
      .from('item-images')
      .download(uploadPath);
    assert.ok(crossDownloadErr, 'Cross-user direct storage download must fail');

    const { data: signedRead, error: signErr } = await admin.storage
      .from('item-images')
      .createSignedUrl(uploadPath, 60);
    assert.ifError(signErr);
    const signedFetch = await fetch(signedRead.signedUrl);
    assert.equal(signedFetch.status, 200);
    record('Private Image Upload & Authorized Signed URL Retrieval', true);

    // 6. Atomic RPC report creation + background_jobs insertion
    const { data: uploadRec, error: uploadRecErr } = await admin
      .from('image_uploads')
      .insert({
        user_id: userAId,
        bucket_id: 'item-images',
        storage_path: uploadPath,
        report_type: 'lost',
        declared_mime_type: 'image/png',
        file_size_bytes: TINY_PNG.length,
        status: 'pending_validation',
        expires_at: new Date(Date.now() + 600_000).toISOString(),
      })
      .select('id')
      .single();
    assert.ifError(uploadRecErr);

    const { data: rpcLost, error: rpcLostErr } = await admin.rpc('create_lost_report_with_job', {
      p_user_id: userAId,
      p_title: 'Live Integration Test Backpack',
      p_category_id: 'bag',
      p_description: 'Navy blue test backpack used for live Supabase integration check.',
      p_visible_traits: 'White stripe on front',
      p_location_id: 'library',
      p_location_detail: 'Floor 2',
      p_last_seen_at: new Date().toISOString(),
      p_content_hash: crypto.createHash('sha256').update(`live-test-${ts}`).digest('hex'),
      p_image_upload_id: uploadRec.id,
      p_detected_mime_type: 'image/png',
      p_sha256_checksum: crypto.createHash('sha256').update(TINY_PNG).digest('hex'),
      p_clues_payload: [{ id: 'c1', mode: 'exact_secret', prompt_ciphertext: 'enc', answer_hmac: 'hmac', answer_ciphertext: null, key_version: 1 }],
      p_has_exact_clues: true,
      p_has_descriptive_clues: false,
      p_clue_count: 1,
    });
    assert.ifError(rpcLostErr);
    const createdLost = Array.isArray(rpcLost) ? rpcLost[0] : rpcLost;
    assert.ok(createdLost?.report_id && createdLost?.job_id);

    const { data: jobRow, error: jobErr } = await admin
      .from('background_jobs')
      .select('id, status, job_type, report_id')
      .eq('id', createdLost.job_id)
      .single();
    assert.ifError(jobErr);
    assert.equal(jobRow.status, 'pending');
    assert.equal(jobRow.report_id, createdLost.report_id);

    // Ensure safe_public_reports_view works and excludes private clues
    const { data: publicReports, error: viewErr } = await clientB
      .from('safe_public_reports_view')
      .select('id, title, has_image')
      .eq('id', createdLost.report_id);
    assert.ifError(viewErr);
    assert.equal(publicReports?.length, 1);

    // Ensure User B still cannot read private_verification_data
    const { data: crossClues } = await clientB
      .from('private_verification_data')
      .select('*')
      .eq('lost_report_id', createdLost.report_id);
    assert.equal(crossClues?.length ?? 0, 0);

    // 7. Atomic Found Report RPC + background job check
    const { data: rpcFound, error: rpcFoundErr } = await admin.rpc('create_found_report_with_job', {
      p_user_id: userBId,
      p_title: 'Live Integration Found Backpack',
      p_category_id: 'bag',
      p_description: 'Blue backpack found near campus library reading room.',
      p_visible_traits: 'White logo',
      p_item_condition: 'Good',
      p_location_id: 'library',
      p_location_detail: 'Floor 2',
      p_found_at: new Date().toISOString(),
      p_content_hash: crypto.createHash('sha256').update(`live-found-${ts}`).digest('hex'),
      p_image_upload_id: null,
      p_detected_mime_type: null,
      p_sha256_checksum: null,
      p_clues_payload: [],
      p_has_exact_clues: false,
      p_has_descriptive_clues: false,
      p_clue_count: 0,
    });
    assert.ifError(rpcFoundErr);
    const createdFound = Array.isArray(rpcFound) ? rpcFound[0] : rpcFound;
    assert.ok(createdFound?.report_id && createdFound?.job_id);

    record('Atomic Lost/Found RPCs, Background Job & Cross-User Clue Isolation', true);
    void tokenA;
    void tokenB;
  } catch (err) {
    record('Live Integration Suite', false, err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  } finally {
    if (createdStoragePaths.length > 0) {
      await admin.storage.from('item-images').remove(createdStoragePaths);
    }
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }
}

void main();
