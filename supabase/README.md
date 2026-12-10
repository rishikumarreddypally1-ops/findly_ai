# Findly AI — Supabase Database & Security Migrations

This folder contains the version-controlled PostgreSQL schema, Row Level Security (RLS) policies, safe public views, private Storage bucket policies, indexes, concurrency-safe background job primitives, and default campus configuration seeds.

## Migration Order

1. `0001_initial_schema.sql` — Extensions (`pgcrypto`, `vector`), lifecycle enums, all 17 core tables, foreign keys, `updated_at` triggers, and Auth profile sync trigger.
2. `0002_security_and_rls.sql` — Enables RLS on all user-facing and internal tables, prevents client `profiles.role` escalation, and isolates sensitive tables from direct client queries.
3. `0003_safe_views_and_permissions.sql` — Creates `security_invoker = true` public views with explicit column whitelists (`public_profiles_view`, `safe_public_reports_view`, `safe_public_matches_view`) and minimal schema/table grants.
4. `0004_storage_policies.sql` — Creates the private `item-images` bucket (5 MB limit, JPEG/PNG/WebP allowlist) and restrictive Storage RLS policies.
5. `0005_indexes_and_constraints.sql` — Performance indexes, partial uniqueness constraints, `pgvector` HNSW index, and `FOR UPDATE SKIP LOCKED` + `lease_token` fenced job functions.
6. `0006_seed_campus_config.sql` — Repeatable seed data for `campus_locations` and `item_categories`.
7. `0007_report_transactions.sql` — Atomic `service_role` RPCs for rate limiting and transactional lost/found report creation with private clues, image validation link, and background job outbox.

## Important Notes

- Sensitive and server-controlled tables (`private_verification_data`, `item_fingerprints`, `verifications`, `verification_attempts`, `recovery_sessions`, `background_jobs`, `image_uploads`, `rate_limits`, `audit_logs`) have **zero direct client `SELECT` access**.
- Server-side endpoints must always verify the caller's Supabase JWT and authorization before using the `service_role` key.
- Before applying migrations to a live Supabase project, verify your chosen Gemini embedding output dimension matches `item_fingerprints.embedding` (`vector(768)`).
