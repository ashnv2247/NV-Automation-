-- ============================================================================
-- PROPOSED MIGRATION 0018: Remove Social Media (B-Series) DB Infrastructure
-- ============================================================================
-- Status:     PROPOSED — NOT EXECUTED. Review & approve before running on live
--             Supabase `nvAutomaiton` (ycufxocevruavnwxfzvy).
-- Safety:     Zero `DROP ... CASCADE`. Drops dependents explicitly in order.
--
-- Pre-checks before running:
--   1. Confirm you want to delete the 6 rows in `public.social_media_posts`.
--   2. Back up `public.social_media_posts`, `public.review_batches`,
--      `public.review_decisions`, and `public.agents` (B1-B11 rows).
--   3. Confirm whether `ops-media` (18 non-staging files) should be kept or archived.
-- ============================================================================

begin;

-- 1. Drop social media staging trigger, function, and index
drop trigger if exists trg_social_media_posts_stage_media on public.social_media_posts;
drop trigger if exists trg_social_media_posts_updated_at on public.social_media_posts;
drop function if exists public.trigger_social_media_staging_upload();
drop index if exists public.idx_social_media_posts_media_staging_status;

-- 2. Drop social media storage RLS policies
drop policy if exists "Operators read staged social media objects" on storage.objects;
drop policy if exists "Operators stage social media objects" on storage.objects;
drop policy if exists "Operators update staged social media objects" on storage.objects;

-- 3. Drop social_media_posts table (backup first!)
drop table if exists public.social_media_posts;

-- 4. Remove B-Series (B1-B11) agents (backup first!)
delete from public.agents where workflow_code = 'B_SOCIAL';

-- 5. Clean up any review_decisions/batches scoped exclusively to social_media
delete from public.review_decisions where content_type = 'social_media';
delete from public.review_batches where batch_type = 'social_media';

alter table public.review_batches
  drop constraint if exists review_batches_batch_type_check;
alter table public.review_batches
  add constraint review_batches_batch_type_check
  check (batch_type in ('daily_content', 'magazine'));

alter table public.review_decisions
  drop constraint if exists review_decisions_content_type_check;
alter table public.review_decisions
  add constraint review_decisions_content_type_check
  check (content_type in ('event', 'business', 'offer', 'magazine'));

commit;

-- Optional post-SQL cleanup (run only if no longer used):
--   DELETE FROM vault.secrets WHERE name IN ('media_worker_secret', 'social_media_worker_url');
--   npx supabase secrets unset MEDIA_WORKER_SECRET --project-ref ycufxocevruavnwxfzvy
