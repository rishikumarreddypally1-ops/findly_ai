import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

const EXPECTED_MIGRATIONS = [
  '0001_initial_schema.sql',
  '0002_security_and_rls.sql',
  '0003_safe_views_and_permissions.sql',
  '0004_storage_policies.sql',
  '0005_indexes_and_constraints.sql',
  '0006_seed_campus_config.sql',
  '0007_report_transactions.sql',
];

const ALL_TABLES = [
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

const SENSITIVE_NO_CLIENT_ACCESS_TABLES = [
  'private_verification_data',
  'item_fingerprints',
  'verifications',
  'verification_attempts',
  'recovery_sessions',
  'image_uploads',
  'background_jobs',
  'rate_limits',
  'audit_logs',
];

function readMigration(name) {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8');
}

function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--.*$/gm, '');
}

test('migrations exist in strict order', () => {
  const actual = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  assert.deepEqual(actual, EXPECTED_MIGRATIONS);
});

test('all 17 tables are created and have RLS enabled', () => {
  const schemaSql = readMigration('0001_initial_schema.sql');
  const rlsSql = readMigration('0002_security_and_rls.sql');

  for (const table of ALL_TABLES) {
    assert.match(
      schemaSql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`),
      `Missing table creation for ${table}`,
    );
    assert.match(
      rlsSql,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
      `Missing ENABLE ROW LEVEL SECURITY for ${table}`,
    );
  }
});

test('sensitive tables have zero permissive client policies or grants', () => {
  const rlsSql = stripSqlComments(readMigration('0002_security_and_rls.sql'));
  const viewsSql = stripSqlComments(readMigration('0003_safe_views_and_permissions.sql'));

  for (const table of SENSITIVE_NO_CLIENT_ACCESS_TABLES) {
    assert.doesNotMatch(
      rlsSql,
      new RegExp(`CREATE POLICY[^;]*?\\bON public\\.${table}\\b`, 'i'),
      `Sensitive table ${table} must not have direct client RLS policies`,
    );
    assert.doesNotMatch(
      viewsSql,
      new RegExp(`GRANT\\s+(SELECT|INSERT|UPDATE|DELETE|ALL)[^;]*?\\bON public\\.${table}\\s+TO\\s+(anon|authenticated)\\b`, 'i'),
      `Sensitive table ${table} must not be granted to anon or authenticated`,
    );
  }
});

test('role escalation and notification tampering guards exist', () => {
  const rlsSql = readMigration('0002_security_and_rls.sql');
  assert.match(rlsSql, /guard_profile_update/);
  assert.match(rlsSql, /NEW\.role IS DISTINCT FROM OLD\.role/);
  assert.match(rlsSql, /guard_notification_update/);
});

test('safe public views use security_invoker, avoid SELECT *, and exclude sensitive columns', () => {
  const viewsSql = stripSqlComments(readMigration('0003_safe_views_and_permissions.sql'));

  assert.doesNotMatch(viewsSql, /SELECT\s+\*/i, 'Safe views must never use SELECT *');

  for (const viewName of [
    'public_profiles_view',
    'safe_public_reports_view',
    'safe_public_matches_view',
  ]) {
    assert.match(
      viewsSql,
      new RegExp(`CREATE OR REPLACE VIEW public\\.${viewName}\\s+WITH \\(security_invoker = true\\)`, 'i'),
      `View ${viewName} must enforce security_invoker = true`,
    );
  }

  const viewDefinitions = viewsSql
    .match(/CREATE OR REPLACE VIEW[\s\S]*?;/gi)
    ?.join('\n') ?? '';

  assert.ok(viewDefinitions.length > 0, 'Expected CREATE OR REPLACE VIEW statements');
  assert.match(viewDefinitions, /\(lr\.primary_image_id IS NOT NULL\) AS has_image/i);
  assert.match(viewDefinitions, /\(fr\.primary_image_id IS NOT NULL\) AS has_image/i);

  for (const forbiddenColumn of [
    'clues_payload',
    'qr_token_hash',
    'otp_hash',
    'admin_notes',
    'dismissed_lost_hash',
    'dismissed_found_hash',
    'content_hash',
    'email',
    'campus_id',
    'role',
  ]) {
    assert.doesNotMatch(
      viewDefinitions,
      new RegExp(`\\b${forbiddenColumn}\\b`, 'i'),
      `Safe views must not expose ${forbiddenColumn}`,
    );
  }

  assert.doesNotMatch(viewsSql, /TO\s+anon\b/i, 'Views and public tables must not be granted to anon');
});

test('storage bucket item-images is private and forbids direct client reads/updates/deletes', () => {
  const storageSql = stripSqlComments(readMigration('0004_storage_policies.sql'));
  assert.match(storageSql, /'item-images'/);
  assert.match(storageSql, /5242880/);
  assert.match(storageSql, /ARRAY\['image\/jpeg', 'image\/png', 'image\/webp'\]/);
  assert.match(storageSql, /public\s*=\s*false/i);
  assert.match(storageSql, /FOR INSERT[\s\S]*TO authenticated/);
  assert.doesNotMatch(storageSql, /FOR (SELECT|UPDATE|DELETE)/i);
});

test('background job functions enforce FOR UPDATE SKIP LOCKED and lease_token fencing', () => {
  const idxSql = readMigration('0005_indexes_and_constraints.sql');
  assert.match(idxSql, /FOR UPDATE SKIP LOCKED/);
  assert.match(idxSql, /lease_token\s*=\s*p_lease_token/);
  assert.match(idxSql, /REVOKE ALL ON FUNCTION public\.claim_background_job[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(idxSql, /REVOKE ALL ON FUNCTION public\.complete_background_job[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(idxSql, /REVOKE ALL ON FUNCTION public\.fail_background_job[\s\S]*FROM PUBLIC, anon, authenticated/);
});

test('default campus locations and categories are seeded idempotently', () => {
  const seedSql = readMigration('0006_seed_campus_config.sql');
  const expectedLocations = [
    'Library',
    'Cafeteria',
    'Academic Blocks',
    'Laboratories',
    'Auditorium',
    'Sports Complex',
    'Hostel',
    'Parking Area',
    'Administrative Office',
    'Other',
  ];

  for (const loc of expectedLocations) {
    assert.match(seedSql, new RegExp(`'${loc}'`), `Missing seeded campus location: ${loc}`);
  }
  assert.match(seedSql, /ON CONFLICT \(id\) DO UPDATE/);
});
