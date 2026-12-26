-- ============================================================================
-- Migration 0016: Automatic Supabase Storage -> Cloudinary Staging Pipeline
-- Reuses existing private `ops-media` bucket and `public.social_media_posts`.
-- ============================================================================

-- 1. Storage RLS on `ops-media` for social-media/staging/*
-- Bucket remains private. Authenticated active operators may read/write ONLY
-- under `social-media/staging/`. Only service_role (internal worker) may delete.
drop policy if exists "Operators stage social media objects" on storage.objects;
create policy "Operators stage social media objects" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'ops-media'
    and name like 'social-media/staging/%'
    and public.is_active_operator()
  );

drop policy if exists "Operators update staged social media objects" on storage.objects;
create policy "Operators update staged social media objects" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'ops-media'
    and name like 'social-media/staging/%'
    and public.is_active_operator()
  )
  with check (
    bucket_id = 'ops-media'
    and name like 'social-media/staging/%'
    and public.is_active_operator()
  );

drop policy if exists "Operators read staged social media objects" on storage.objects;
create policy "Operators read staged social media objects" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'ops-media'
    and name like 'social-media/staging/%'
    and public.is_active_operator()
  );

-- 2. Partial index for fast worker/sweep discovery of staged/pending-cleanup posts
create index if not exists idx_social_media_posts_media_staging_status
  on public.social_media_posts ((preparation_draft->'media_staging'->>'status'))
  where preparation_draft ? 'media_staging';

-- 3. Non-blocking trigger function to dispatch internal worker via pg_net
create or replace function public.trigger_social_media_staging_upload()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_staging jsonb;
  v_staging_status text;
  v_staging_version integer;
  v_objects_count integer;
  v_processed_version text;
  v_worker_url text;
  v_worker_secret text;
begin
  -- Never trigger for terminal or already-approved/published records
  if new.status in ('Approved', 'Rejected', 'Published') then
    return new;
  end if;

  if new.preparation_status is null
     or new.preparation_status not in ('pending', 'in_progress', 'needs_revision') then
    return new;
  end if;

  if new.preparation_draft is null or not (new.preparation_draft ? 'media_staging') then
    return new;
  end if;

  v_staging := new.preparation_draft->'media_staging';
  v_staging_status := coalesce(v_staging->>'status', '');
  if v_staging_status <> 'staged' then
    return new;
  end if;

  v_objects_count := jsonb_array_length(coalesce(v_staging->'objects', '[]'::jsonb));
  if v_objects_count <= 0 then
    return new;
  end if;

  -- Verify preparation_version matches staged metadata
  v_staging_version := coalesce(
    nullif(v_staging->>'preparation_version', '')::integer,
    new.preparation_version
  );
  if v_staging_version <> new.preparation_version then
    return new;
  end if;

  -- Skip if this exact version was already processed
  v_processed_version := coalesce(v_staging->>'processed_version', '');
  if v_processed_version = new.preparation_version::text then
    return new;
  end if;

  -- Prevent recursive re-fire on unrelated updates when staging payload is unchanged
  if tg_op = 'UPDATE' then
    if (old.preparation_draft->'media_staging') is not distinct from v_staging
       and old.preparation_version is not distinct from new.preparation_version then
      return new;
    end if;
  end if;

  -- Best-effort asynchronous worker invocation via pg_net
  begin
    select decrypted_secret into v_worker_url
      from vault.decrypted_secrets
     where name = 'social_media_worker_url'
     limit 1;
    select decrypted_secret into v_worker_secret
      from vault.decrypted_secrets
     where name = 'media_worker_secret'
     limit 1;

    if v_worker_url is not null and v_worker_secret is not null then
      perform net.http_post(
        url := v_worker_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || v_worker_secret
        ),
        body := jsonb_build_object(
          'record_id', new.id,
          'preparation_version', new.preparation_version,
          'trigger', 'pg_net'
        )
      );
    end if;
  exception when others then
    -- Internal sweep / API read-through will still process staged records
    null;
  end;

  return new;
end;
$$;

drop trigger if exists trg_social_media_posts_stage_media on public.social_media_posts;
create trigger trg_social_media_posts_stage_media
  after insert or update on public.social_media_posts
  for each row execute function public.trigger_social_media_staging_upload();
