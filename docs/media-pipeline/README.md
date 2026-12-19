# Automated Supabase-to-Cloudinary Media Pipeline

## Architecture
`Gemini Research Agent` → `INSERT/UPDATE` (`events`, `businesses`, `offers`) → `enqueue_media_upload_job()` trigger → `public.media_upload_jobs` → async `pg_net` / `pg_cron` → `process-media-upload` Edge Function → SSRF & magic-byte validation → reusable asset check → signed Cloudinary upload → `complete_media_upload_job()` RPC → `public.canonical_assets` + `permanent_image_url` update + post-commit persistence verification.

## Implemented Files
- **Migration:** `supabase/migrations/0009_media_upload_pipeline.sql`
  - `public.media_upload_jobs` queue with partial unique index `uq_media_upload_jobs_active`, status constraints, RLS (`service_role` full access, `authenticated` operator read-only).
  - Additive columns on `public.canonical_assets` (`cloudinary_asset_id`, `source_url_hash`, `etag`, `attribution`, `usage_authorized`).
  - Non-blocking, loop-safe trigger `enqueue_media_upload_job()` attached to `events`, `businesses`, and `offers` (fires on `image_url` insert/change and cancels active jobs on `DELETE`).
  - Atomic RPCs: `claim_media_upload_jobs` (`FOR UPDATE SKIP LOCKED` + stale lock recovery) and `complete_media_upload_job` (checks `image_url` hasn't changed, replaces prior active asset, inserts new asset, updates `permanent_image_url`, `image_public_id`, `image_path`, `image_storage_provider = 'cloudinary'` without altering editorial status, QA, or `preparation_version`).
  - `pg_cron` recovery job (`process-media-upload-recovery`, every 2 minutes).
- **Edge Function:** `supabase/functions/process-media-upload/index.ts`
  - Authenticated via `MEDIA_WORKER_SECRET` or `SUPABASE_SERVICE_ROLE_KEY`.
  - Preserves pending jobs (`503`) if Cloudinary secrets are missing.
  - SSRF guard (HTTPS/HTTP only, DNS resolution check, private/reserved IP block, manual redirect hop validation, 15s timeout, 10 MB limit, JPEG/PNG/WebP magic-byte verification).
  - Reusable asset deduplication via `source_url_hash`.
  - Signed Cloudinary remote URL upload (with binary fallback) and deterministic `public_id`.
  - Exponential backoff (`1m`, `5m`, `15m`, `1h`, `6h`) for transient errors; permanent failure classification for invalid/404/SSRF URLs.
- **Backfill Script:** `scripts/backfill-media-pipeline.mjs`
  - Dry-run result against live Supabase (`2026-12-19`): `total_inspected: 52`, `eligible: 29`, `already_valid_cloudinary: 1`, `duplicate_urls: 2`, `missing_image_url: 11`, `excluded_rejected: 11`, `estimated_new_uploads: 27`.

## Deployment Commands (Project `ycufxocevruavnwxfzvy`)
Run from an account with access to `nvAutomaiton` (`ycufxocevruavnwxfzvy`):
```bash
npx supabase login
npx supabase link --project-ref ycufxocevruavnwxfzvy
npx supabase db push
npx supabase secrets set CLOUDINARY_CLOUD_NAME=... CLOUDINARY_API_KEY=... CLOUDINARY_API_SECRET=... MEDIA_WORKER_SECRET=...
npx supabase functions deploy process-media-upload --no-verify-jwt
```
Then configure Postgres settings for `pg_net` / `pg_cron` dispatch:
```sql
alter database postgres set app.settings.media_edge_function_url = 'https://ycufxocevruavnwxfzvy.supabase.co/functions/v1/process-media-upload';
alter database postgres set app.settings.media_worker_secret = '<MEDIA_WORKER_SECRET>';
```
And run the backfill after reviewing dry-run output:
```bash
node scripts/backfill-media-pipeline.mjs --execute --batch-size=25
```
