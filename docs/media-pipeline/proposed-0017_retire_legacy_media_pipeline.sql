-- ============================================================================
-- PROPOSED MIGRATION 0017: Retire Broken A-Series Media Upload Triggers
-- ============================================================================
-- Status:     PROPOSED — AWAITING OPERATOR APPROVAL BEFORE PRODUCTION EXECUTION
-- Project:    nvAutomaiton (ycufxocevruavnwxfzvy)
-- Scope:      A-Series ONLY (legacy migration 0009 orphans).
--
-- Confirmed Live Bug (reproduced in ROLLBACK transaction on 2026-12-30):
--   - INSERT with external image_url     -> ERROR 42P01: relation "public.canonical_assets" does not exist
--   - UPDATE changing image_url          -> ERROR 42P01: relation "public.canonical_assets" does not exist
--   - DELETE event/business/offer        -> ERROR 42P01: relation "public.media_upload_jobs" does not exist
--   - INSERT matching Cloudinary URL     -> OK (bypasses missing tables)
--
-- Verified Dependents (pg_depend on 2026-12-30):
--   `public.enqueue_media_upload_job()` has EXACTLY 3 dependents:
--     1. trg_events_enqueue_media      on public.events
--     2. trg_businesses_enqueue_media  on public.businesses
--     3. trg_offers_enqueue_media      on public.offers
--   Zero views, policies, or other functions reference `canonical_assets`,
--   `media_upload_jobs`, `enqueue_media_upload_job`, or `process-media-upload`.
--
-- Safety Guarantees:
--   - ZERO `DROP ... CASCADE` statements.
--   - ZERO table or column drops (all 113 Cloudinary URLs & IDs preserved).
--   - ZERO row modifications or deletions.
--   - Does NOT touch B-Series infrastructure:
--       * Keeps private `ops-media` bucket and all 18 existing objects.
--       * Keeps all 3 `storage.objects` RLS policies for `social-media/staging/%`.
--       * Keeps `trg_social_media_posts_stage_media`.
--       * Keeps `public.trigger_social_media_staging_upload()`.
--       * Keeps `idx_social_media_posts_media_staging_status`.
--       * Keeps `media_worker_secret` (USED by `trigger_social_media_staging_upload()`).
--
-- Backup / Rollback:
--   Full verbatim definitions captured in `proposed-0017_rollback.sql`.
-- ============================================================================

begin;

-- 1. Drop the 3 broken A-Series triggers explicitly (no CASCADE)
drop trigger if exists trg_events_enqueue_media on public.events;
drop trigger if exists trg_businesses_enqueue_media on public.businesses;
drop trigger if exists trg_offers_enqueue_media on public.offers;

-- 2. Drop the orphaned function (only after all 3 dependents are removed)
drop function if exists public.enqueue_media_upload_job();

commit;

-- ============================================================================
-- Post-Migration Manual Cleanup (run separately ONLY AFTER approval)
-- ============================================================================
-- 1. Delete unused Edge Function `process-media-upload` (ACTIVE v2):
--      npx supabase functions delete process-media-upload --project-ref ycufxocevruavnwxfzvy
--
-- 2. Delete A-Series-only Vault secret (`media_edge_function_url`):
--      DELETE FROM vault.secrets WHERE name = 'media_edge_function_url';
--
--    DO NOT DELETE `media_worker_secret` from Vault or Edge Function secrets:
--    `public.trigger_social_media_staging_upload()` (B-Series) still reads it!
--
--    DO NOT DELETE `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, or
--    `CLOUDINARY_API_SECRET` if Hive manual editor uploads remain enabled.
