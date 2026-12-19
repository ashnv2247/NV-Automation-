-- ============================================================================
-- Migration 0009: Automated Supabase-to-Cloudinary Media Ingestion Pipeline
-- ============================================================================
-- Adds:
--   1. public.media_upload_jobs queue with idempotency constraints & RLS
--   2. Additive provenance columns on public.canonical_assets
--   3. Reusable PostgreSQL trigger on events, businesses, offers (non-blocking)
--   4. Atomic claim_media_upload_jobs & complete_media_upload_job RPCs
--   5. Optional pg_net webhook dispatch + pg_cron recovery schedule
-- ============================================================================

create extension if not exists pgcrypto;

do $$
begin
  create extension if not exists pg_net;
exception when others then
  null;
end $$;

-- 1. Additive provenance columns on existing public.canonical_assets
alter table public.canonical_assets
  add column if not exists cloudinary_asset_id text,
  add column if not exists source_url_hash text,
  add column if not exists etag text,
  add column if not exists attribution text,
  add column if not exists usage_authorized boolean not null default true;

create index if not exists idx_canonical_assets_source_hash
  on public.canonical_assets(source_url_hash)
  where lifecycle_status = 'active' and storage_provider = 'cloudinary';

-- 2. Central Media Upload Queue
create table if not exists public.media_upload_jobs (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null,
  content_type text not null check (content_type in ('event', 'business', 'offer')),
  source_field text not null default 'image_url',
  source_url text not null,
  source_url_hash text not null,
  source_version integer not null default 0,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'retry_scheduled', 'failed', 'skipped', 'cancelled')),
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  next_retry_at timestamptz default now(),
  locked_at timestamptz,
  locked_by text,
  cloudinary_asset_id text,
  cloudinary_public_id text,
  cloudinary_url text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Prevent duplicate active jobs for the same record, field, source URL hash & version
create unique index if not exists uq_media_upload_jobs_active
  on public.media_upload_jobs(content_type, record_id, source_field, source_url_hash, source_version)
  where status in ('pending', 'processing', 'retry_scheduled');

create index if not exists idx_media_upload_jobs_queue
  on public.media_upload_jobs(status, next_retry_at)
  where status in ('pending', 'retry_scheduled');

create index if not exists idx_media_upload_jobs_record
  on public.media_upload_jobs(content_type, record_id);

create index if not exists idx_media_upload_jobs_hash
  on public.media_upload_jobs(source_url_hash);

drop trigger if exists trg_media_upload_jobs_updated_at on public.media_upload_jobs;
create trigger trg_media_upload_jobs_updated_at
  before update on public.media_upload_jobs
  for each row execute function public.set_updated_at();

alter table public.media_upload_jobs enable row level security;

drop policy if exists "media_upload_jobs_service_all" on public.media_upload_jobs;
create policy "media_upload_jobs_service_all" on public.media_upload_jobs
  for all to service_role using (true) with check (true);

drop policy if exists "media_upload_jobs_authenticated_read" on public.media_upload_jobs;
create policy "media_upload_jobs_authenticated_read" on public.media_upload_jobs
  for select to authenticated using (public.is_active_operator());

grant all on table public.media_upload_jobs to service_role;
grant select on table public.media_upload_jobs to authenticated;

-- 3. Trigger Helper: Enqueue Media Upload Job (Non-blocking, Loop-safe)
create or replace function public.enqueue_media_upload_job()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_content_type text;
  v_source_url text;
  v_source_hash text;
  v_version integer;
  v_has_matching_asset boolean := false;
  v_job_id uuid;
  v_webhook_url text;
  v_webhook_secret text;
begin
  v_content_type := case tg_table_name
    when 'events' then 'event'
    when 'businesses' then 'business'
    when 'offers' then 'offer'
    else null
  end;
  if v_content_type is null then
    return coalesce(new, old);
  end if;

  -- On DELETE, cancel any pending/retryable jobs for this record
  if tg_op = 'DELETE' then
    update public.media_upload_jobs
       set status = 'cancelled',
           last_error = 'Canonical record deleted before processing.',
           locked_at = null,
           locked_by = null
     where content_type = v_content_type
       and record_id = old.id
       and status in ('pending', 'retry_scheduled');
    return old;
  end if;

  -- On UPDATE, only react when image_url itself actually changes (prevents recursive loops)
  if tg_op = 'UPDATE' then
    if new.image_url is not distinct from old.image_url then
      return new;
    end if;
  end if;

  v_source_url := nullif(trim(coalesce(new.image_url, '')), '');
  if v_source_url is null then
    return new;
  end if;

  -- Basic HTTP/HTTPS eligibility check
  if v_source_url !~* '^https?://' then
    return new;
  end if;

  -- Skip if image_url is already the permanent Cloudinary URL stored on this record
  if new.permanent_image_url is not null
     and trim(new.permanent_image_url) = v_source_url
     and new.image_storage_provider = 'cloudinary' then
    return new;
  end if;

  v_source_hash := encode(digest(v_source_url, 'sha256'), 'hex');
  v_version := coalesce(new.preparation_version, 0);

  -- Check if this record already has an active verified Cloudinary asset for this exact source_url_hash
  select exists (
    select 1
      from public.canonical_assets ca
     where ca.content_type = v_content_type
       and ca.record_id = new.id
       and ca.lifecycle_status = 'active'
       and ca.storage_provider = 'cloudinary'
       and (ca.source_url_hash = v_source_hash or ca.source_url = v_source_url)
  ) into v_has_matching_asset;

  if v_has_matching_asset and new.permanent_image_url is not null then
    return new;
  end if;

  -- Cancel obsolete queued jobs for older URLs on this record
  update public.media_upload_jobs
     set status = 'cancelled',
         last_error = 'Superseded by updated image_url.',
         locked_at = null,
         locked_by = null
   where content_type = v_content_type
     and record_id = new.id
     and source_field = 'image_url'
     and source_url_hash <> v_source_hash
     and status in ('pending', 'retry_scheduled');

  insert into public.media_upload_jobs (
    record_id,
    content_type,
    source_field,
    source_url,
    source_url_hash,
    source_version,
    status,
    next_retry_at
  )
  values (
    new.id,
    v_content_type,
    'image_url',
    v_source_url,
    v_source_hash,
    v_version,
    'pending',
    now()
  )
  on conflict (content_type, record_id, source_field, source_url_hash, source_version)
  where status in ('pending', 'processing', 'retry_scheduled')
  do nothing
  returning id into v_job_id;

  -- Best-effort asynchronous Edge Function invocation via pg_net (never blocks transaction)
  if v_job_id is not null then
    begin
      select decrypted_secret into v_webhook_url
        from vault.decrypted_secrets
       where name = 'media_edge_function_url'
       limit 1;
      select decrypted_secret into v_webhook_secret
        from vault.decrypted_secrets
       where name = 'media_worker_secret'
       limit 1;
      if v_webhook_url is not null and v_webhook_secret is not null then
        perform net.http_post(
          url := v_webhook_url,
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_webhook_secret
          ),
          body := jsonb_build_object('job_id', v_job_id, 'trigger', 'pg_net')
        );
      end if;
    exception when others then
      -- Cron recovery will pick up pending jobs if immediate webhook dispatch is unavailable
      null;
    end;
  end if;

  return new;
end;
$$;

-- Attach triggers to events, businesses, and offers
drop trigger if exists trg_events_enqueue_media on public.events;
create trigger trg_events_enqueue_media
  after insert or update or delete on public.events
  for each row execute function public.enqueue_media_upload_job();

drop trigger if exists trg_businesses_enqueue_media on public.businesses;
create trigger trg_businesses_enqueue_media
  after insert or update or delete on public.businesses
  for each row execute function public.enqueue_media_upload_job();

drop trigger if exists trg_offers_enqueue_media on public.offers;
create trigger trg_offers_enqueue_media
  after insert or update or delete on public.offers
  for each row execute function public.enqueue_media_upload_job();

-- 4. Atomic Job Claim RPC (Concurrency-safe + Stale Lock Recovery)
create or replace function public.claim_media_upload_jobs(
  p_worker_id text,
  p_limit integer default 5,
  p_stale_minutes integer default 10,
  p_job_id uuid default null
)
returns setof public.media_upload_jobs
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  -- Recover stale processing locks before claiming
  update public.media_upload_jobs
     set status = 'retry_scheduled',
         locked_at = null,
         locked_by = null,
         next_retry_at = now(),
         last_error = coalesce(last_error, 'Recovered stale worker lock.')
   where status = 'processing'
     and locked_at < now() - make_interval(mins => greatest(1, p_stale_minutes));

  return query
  with candidates as (
    select j.id
      from public.media_upload_jobs j
     where (p_job_id is null or j.id = p_job_id)
       and (
         j.status = 'pending'
         or (j.status = 'retry_scheduled' and coalesce(j.next_retry_at, now()) <= now())
       )
       and j.attempt_count < j.max_attempts
     order by j.created_at asc
     limit greatest(1, least(25, p_limit))
     for update skip locked
  )
  update public.media_upload_jobs j
     set status = 'processing',
         locked_at = now(),
         locked_by = p_worker_id,
         attempt_count = j.attempt_count + 1
    from candidates c
   where j.id = c.id
  returning j.*;
end;
$$;

-- 5. Atomic Persistence RPC (Asset + Canonical Record + Job Completion)
create or replace function public.complete_media_upload_job(
  p_job_id uuid,
  p_content_type text,
  p_record_id uuid,
  p_expected_source_url text,
  p_source_url_hash text,
  p_cloudinary_asset_id text,
  p_public_id text,
  p_secure_url text,
  p_mime_type text,
  p_file_size integer,
  p_width integer,
  p_height integer,
  p_etag text default null,
  p_actor text default 'media-worker'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_table text;
  v_rec_id uuid;
  v_curr_source text;
  v_asset_id uuid;
begin
  v_table := case p_content_type
    when 'event' then 'events'
    when 'business' then 'businesses'
    when 'offer' then 'offers'
    else null
  end;
  if v_table is null then
    raise exception 'Unsupported content_type: %', p_content_type;
  end if;

  execute format('select id, image_url from public.%I where id = $1 for update', v_table)
    into v_rec_id, v_curr_source
    using p_record_id;

  if v_rec_id is null then
    update public.media_upload_jobs
       set status = 'cancelled',
           last_error = 'Record deleted prior to completion.',
           locked_at = null,
           locked_by = null
     where id = p_job_id;
    return jsonb_build_object('outcome', 'cancelled', 'reason', 'record_deleted');
  end if;

  if nullif(trim(coalesce(v_curr_source, '')), '') is distinct from nullif(trim(coalesce(p_expected_source_url, '')), '') then
    update public.media_upload_jobs
       set status = 'cancelled',
           last_error = 'Source image_url changed while upload was in progress.',
           locked_at = null,
           locked_by = null
     where id = p_job_id;
    return jsonb_build_object('outcome', 'cancelled', 'reason', 'source_url_changed');
  end if;

  -- Mark prior active assets for this record as replaced
  update public.canonical_assets
     set lifecycle_status = 'replaced',
         replaced_at = now()
   where content_type = p_content_type
     and record_id = p_record_id
     and lifecycle_status = 'active';

  insert into public.canonical_assets (
    content_type,
    record_id,
    storage_provider,
    public_id,
    pathname,
    permanent_url,
    source_url,
    source_url_hash,
    cloudinary_asset_id,
    etag,
    mime_type,
    file_size,
    width,
    height,
    purpose,
    uploaded_by,
    lifecycle_status
  ) values (
    p_content_type,
    p_record_id,
    'cloudinary',
    p_public_id,
    p_public_id,
    p_secure_url,
    p_expected_source_url,
    p_source_url_hash,
    p_cloudinary_asset_id,
    p_etag,
    p_mime_type,
    p_file_size,
    p_width,
    p_height,
    'cover',
    p_actor,
    'active'
  )
  returning id into v_asset_id;

  -- Update canonical record without altering editorial status, QA, or preparation_version
  execute format(
    'update public.%I set
       permanent_image_url = $2,
       image_public_id = $3,
       image_path = $3,
       image_storage_provider = ''cloudinary'',
       updated_by = $4
     where id = $1',
    v_table
  ) using p_record_id, p_secure_url, p_public_id, p_actor;

  update public.media_upload_jobs
     set status = 'completed',
         cloudinary_asset_id = p_cloudinary_asset_id,
         cloudinary_public_id = p_public_id,
         cloudinary_url = p_secure_url,
         last_error = null,
         locked_at = null,
         locked_by = null,
         completed_at = now()
   where id = p_job_id;

  return jsonb_build_object(
    'outcome', 'completed',
    'asset_id', v_asset_id,
    'permanent_url', p_secure_url,
    'public_id', p_public_id
  );
end;
$$;

-- 6. Scheduled Cron Recovery (every 2 minutes when pg_cron & pg_net are available)
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('process-media-upload-recovery');
  perform cron.schedule(
    'process-media-upload-recovery',
    '*/2 * * * *',
    $cron$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'media_edge_function_url' limit 1),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'media_worker_secret' limit 1), '')
      ),
      body := jsonb_build_object('limit', 10, 'trigger', 'pg_cron')
    )
    where (select decrypted_secret from vault.decrypted_secrets where name = 'media_edge_function_url' limit 1) is not null
      and exists (
        select 1 from public.media_upload_jobs
        where status = 'pending'
           or (status = 'retry_scheduled' and next_retry_at <= now())
           or (status = 'processing' and locked_at < now() - interval '10 minutes')
      );
    $cron$
  );
exception when others then
  null;
end $$;
