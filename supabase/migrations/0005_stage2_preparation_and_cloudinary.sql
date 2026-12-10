-- ============================================================================
-- Migration 0005: Stage 2 Content Preparation, 4-Channel Readiness,
--                 Batches, Canonical Offers, and Cloudinary Asset Registry
-- Preserves all existing tables & Stage 1/3 workflows.
-- ============================================================================

-- 1. Extend canonical events & businesses with Stage 2, batch, Cloudinary, and 4-channel fields
do $$
declare
  tbl text;
begin
  foreach tbl in array array['events', 'businesses'] loop
    execute format('alter table public.%I add column if not exists short_description text', tbl);
    execute format('alter table public.%I add column if not exists batch_id uuid', tbl);
    execute format('alter table public.%I add column if not exists batch_name text', tbl);
    execute format('alter table public.%I add column if not exists preparation_status text not null default ''pending''', tbl);
    execute format('alter table public.%I add column if not exists preparation_draft jsonb', tbl);
    execute format('alter table public.%I add column if not exists original_snapshot jsonb', tbl);
    execute format('alter table public.%I add column if not exists preparation_version integer not null default 0', tbl);
    execute format('alter table public.%I add column if not exists preparation_notes text', tbl);
    execute format('alter table public.%I add column if not exists prepared_at timestamptz', tbl);
    execute format('alter table public.%I add column if not exists prepared_by text', tbl);
    execute format('alter table public.%I add column if not exists committed_at timestamptz', tbl);
    execute format('alter table public.%I add column if not exists committed_by text', tbl);
    execute format('alter table public.%I add column if not exists permanent_image_url text', tbl);
    execute format('alter table public.%I add column if not exists image_public_id text', tbl);
    execute format('alter table public.%I add column if not exists image_storage_provider text', tbl);
    execute format('alter table public.%I add column if not exists website_status text not null default ''pending''', tbl);
    execute format('alter table public.%I add column if not exists facebook_status text not null default ''not_selected''', tbl);
    execute format('alter table public.%I add column if not exists instagram_status text not null default ''not_selected''', tbl);
    execute format('alter table public.%I add column if not exists email_status text not null default ''not_selected''', tbl);
  end loop;
end $$;

-- Check constraints for events & businesses Stage 2 + channel statuses
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_events_preparation_status') then
    alter table public.events add constraint chk_events_preparation_status
      check (preparation_status in ('pending', 'in_progress', 'needs_revision', 'ready'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_businesses_preparation_status') then
    alter table public.businesses add constraint chk_businesses_preparation_status
      check (preparation_status in ('pending', 'in_progress', 'needs_revision', 'ready'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_events_channels') then
    alter table public.events add constraint chk_events_channels check (
      website_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived') and
      facebook_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived') and
      instagram_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived') and
      email_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived')
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chk_businesses_channels') then
    alter table public.businesses add constraint chk_businesses_channels check (
      website_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived') and
      facebook_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived') and
      instagram_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived') and
      email_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived')
    );
  end if;
end $$;

create index if not exists idx_events_prep_status on public.events(preparation_status);
create index if not exists idx_events_batch_id on public.events(batch_id);
create index if not exists idx_businesses_prep_status on public.businesses(preparation_status);
create index if not exists idx_businesses_batch_id on public.businesses(batch_id);

-- 2. Canonical Offers Table (for Stage 2 parity with events & businesses)
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  short_description text,
  description text,
  category text not null default 'general',
  business_id uuid references public.businesses(id) on delete set null,
  business_name text,
  discount_info text,
  offer_terms text,
  starts_at timestamptz,
  expires_at timestamptz,
  redemption_instructions text,
  suburb text,
  tags text[] not null default '{}',
  source_url text,
  image_url text,
  image_path text,
  permanent_image_url text,
  image_public_id text,
  image_storage_provider text,

  -- Batch & 3-Stage Workflow State
  batch_id uuid,
  batch_name text,
  status text not null default 'pending_screening'
    check (status in ('pending_screening', 'rejected', 'accepted', 'preparing', 'ready_to_publish')),
  review_notes text,
  approved_at timestamptz,
  approved_by text,

  -- Stage 2 Preparation Lifecycle
  preparation_status text not null default 'pending'
    check (preparation_status in ('pending', 'in_progress', 'needs_revision', 'ready')),
  preparation_draft jsonb,
  original_snapshot jsonb,
  preparation_version integer not null default 0,
  preparation_notes text,
  prepared_at timestamptz,
  prepared_by text,
  committed_at timestamptz,
  committed_by text,

  -- Independent 4-Channel Publishing Readiness
  website_status text not null default 'pending'
    check (website_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived')),
  facebook_status text not null default 'not_selected'
    check (facebook_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived')),
  instagram_status text not null default 'not_selected'
    check (instagram_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived')),
  email_status text not null default 'not_selected'
    check (email_status in ('not_selected', 'pending', 'ready', 'published', 'failed', 'archived')),

  -- Independent Publication Tracking
  is_published boolean not null default false,
  published_url text,
  published_at timestamptz,
  external_record_id text,
  last_publish_error text,

  -- Actor Tracking
  created_by text not null default 'human',
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chk_canonical_offers_dates check (expires_at is null or starts_at is null or expires_at >= starts_at)
);

create index if not exists idx_canonical_offers_status on public.offers(status);
create index if not exists idx_canonical_offers_prep_status on public.offers(preparation_status);
create index if not exists idx_canonical_offers_batch_id on public.offers(batch_id);
create index if not exists idx_canonical_offers_published on public.offers(is_published);

create trigger trg_canonical_offers_updated_at
  before update on public.offers
  for each row execute function public.set_updated_at();

alter table public.offers enable row level security;

drop policy if exists "offers_service_all" on public.offers;
create policy "offers_service_all" on public.offers
  for all to service_role using (true) with check (true);

drop policy if exists "offers_authenticated_all" on public.offers;
create policy "offers_authenticated_all" on public.offers
  for all to authenticated using (true) with check (true);

-- 3. Lightweight Permanent Asset Registry (Cloudinary & fallback metadata + cleanup)
create table if not exists public.canonical_assets (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('event', 'business', 'offer')),
  record_id uuid not null,
  storage_provider text not null default 'cloudinary'
    check (storage_provider in ('cloudinary', 'supabase_fallback')),
  public_id text not null,
  pathname text not null,
  permanent_url text not null,
  source_url text,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  width integer,
  height integer,
  purpose text not null default 'cover' check (purpose in ('cover', 'logo', 'social', 'branded')),
  uploaded_by text not null default 'human',
  lifecycle_status text not null default 'active'
    check (lifecycle_status in ('active', 'replaced', 'orphaned', 'deleted')),
  created_at timestamptz not null default now(),
  replaced_at timestamptz,
  deleted_at timestamptz
);

create index if not exists idx_canonical_assets_record on public.canonical_assets(content_type, record_id);
create index if not exists idx_canonical_assets_status on public.canonical_assets(lifecycle_status);
create index if not exists idx_canonical_assets_public_id on public.canonical_assets(public_id);

alter table public.canonical_assets enable row level security;

drop policy if exists "canonical_assets_service_all" on public.canonical_assets;
create policy "canonical_assets_service_all" on public.canonical_assets
  for all to service_role using (true) with check (true);

drop policy if exists "canonical_assets_authenticated_all" on public.canonical_assets;
create policy "canonical_assets_authenticated_all" on public.canonical_assets
  for all to authenticated using (true) with check (true);

-- 4. Database Views for Agent Discovery & Stage 2 Reporting (security_invoker = true)
create or replace view public.content_preparation_overview
with (security_invoker = true) as
select
  'event'::text as content_type,
  id,
  title as display_name,
  slug,
  category,
  suburb,
  status as workflow_status,
  preparation_status,
  preparation_version,
  batch_id,
  batch_name,
  approved_at,
  approved_by,
  prepared_at,
  prepared_by,
  committed_at,
  committed_by,
  coalesce(permanent_image_url, image_url) as effective_image_url,
  (permanent_image_url is not null or image_path is not null) as has_permanent_image,
  website_status,
  facebook_status,
  instagram_status,
  email_status,
  is_published,
  published_url,
  starts_at as relevant_date,
  created_at,
  updated_at
from public.events
union all
select
  'business'::text as content_type,
  id,
  business_name as display_name,
  slug,
  business_category as category,
  suburb,
  status as workflow_status,
  preparation_status,
  preparation_version,
  batch_id,
  batch_name,
  approved_at,
  approved_by,
  prepared_at,
  prepared_by,
  committed_at,
  committed_by,
  coalesce(permanent_image_url, image_url) as effective_image_url,
  (permanent_image_url is not null or image_path is not null) as has_permanent_image,
  website_status,
  facebook_status,
  instagram_status,
  email_status,
  is_published,
  published_url,
  null::timestamptz as relevant_date,
  created_at,
  updated_at
from public.businesses
union all
select
  'offer'::text as content_type,
  id,
  title as display_name,
  slug,
  category,
  suburb,
  status as workflow_status,
  preparation_status,
  preparation_version,
  batch_id,
  batch_name,
  approved_at,
  approved_by,
  prepared_at,
  prepared_by,
  committed_at,
  committed_by,
  coalesce(permanent_image_url, image_url) as effective_image_url,
  (permanent_image_url is not null or image_path is not null) as has_permanent_image,
  website_status,
  facebook_status,
  instagram_status,
  email_status,
  is_published,
  published_url,
  expires_at as relevant_date,
  created_at,
  updated_at
from public.offers;

create or replace view public.approved_content_for_preparation
with (security_invoker = true) as
select *
from public.content_preparation_overview
where workflow_status in ('accepted', 'preparing', 'ready_to_publish');

create or replace view public.batch_preparation_summary
with (security_invoker = true) as
select
  batch_id,
  max(batch_name) as batch_name,
  content_type,
  count(*)::integer as total_approved,
  count(*) filter (where preparation_status = 'pending')::integer as pending_preparation,
  count(*) filter (where preparation_status = 'in_progress')::integer as in_progress,
  count(*) filter (where preparation_status = 'ready')::integer as ready,
  count(*) filter (where preparation_status = 'needs_revision')::integer as needs_revision
from public.approved_content_for_preparation
where batch_id is not null
group by batch_id, content_type;

create or replace view public.website_ready_content
with (security_invoker = true) as
select * from public.approved_content_for_preparation
where preparation_status = 'ready' and website_status = 'ready';

create or replace view public.facebook_ready_content
with (security_invoker = true) as
select * from public.approved_content_for_preparation
where preparation_status = 'ready' and facebook_status = 'ready';

create or replace view public.instagram_ready_content
with (security_invoker = true) as
select * from public.approved_content_for_preparation
where preparation_status = 'ready' and instagram_status = 'ready';

create or replace view public.email_ready_content
with (security_invoker = true) as
select * from public.approved_content_for_preparation
where preparation_status = 'ready' and email_status = 'ready';

-- 5. Controlled Database Functions for Stage 2 Mutations
create or replace function public.start_content_preparation(
  p_content_type text,
  p_record_id uuid,
  p_actor text
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_table text;
  v_row jsonb;
  v_status text;
  v_prep text;
  v_ver integer;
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

  execute format('select to_jsonb(t) from public.%I t where id = $1', v_table) into v_row using p_record_id;
  if v_row is null then
    raise exception 'Record not found: %', p_record_id;
  end if;

  v_status := v_row->>'status';
  if v_status not in ('accepted', 'preparing', 'ready_to_publish') then
    raise exception 'Record must be approved before preparation (current status: %)', v_status;
  end if;

  v_prep := v_row->>'preparation_status';
  v_ver := coalesce((v_row->>'preparation_version')::integer, 0);

  execute format(
    'update public.%I set
       original_snapshot = coalesce(original_snapshot, to_jsonb(public.%I.*) - ''preparation_draft'' - ''original_snapshot''),
       preparation_status = case when preparation_status = ''ready'' then ''ready'' else ''in_progress'' end,
       status = case when status = ''accepted'' then ''preparing'' else status end,
       preparation_version = case when preparation_version = 0 then 1 else preparation_version end,
       prepared_at = coalesce(prepared_at, now()),
       prepared_by = coalesce(prepared_by, $2),
       updated_by = $2
     where id = $1
     returning to_jsonb(public.%I.*)',
    v_table, v_table, v_table
  ) into v_row using p_record_id, p_actor;

  return v_row;
end;
$$;

create or replace function public.update_preparation_draft(
  p_content_type text,
  p_record_id uuid,
  p_draft jsonb,
  p_expected_version integer,
  p_notes text,
  p_actor text
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_table text;
  v_row jsonb;
  v_curr_ver integer;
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

  execute format('select preparation_version from public.%I where id = $1', v_table) into v_curr_ver using p_record_id;
  if v_curr_ver is null then
    raise exception 'Record not found: %', p_record_id;
  end if;
  if p_expected_version is not null and v_curr_ver <> p_expected_version then
    raise exception 'VERSION_CONFLICT: expected version %, current version %', p_expected_version, v_curr_ver;
  end if;

  execute format(
    'update public.%I set
       original_snapshot = coalesce(original_snapshot, to_jsonb(public.%I.*) - ''preparation_draft'' - ''original_snapshot''),
       preparation_draft = coalesce(preparation_draft, ''{}''::jsonb) || $2,
       preparation_status = ''in_progress'',
       status = case when status = ''accepted'' then ''preparing'' else status end,
       preparation_version = preparation_version + 1,
       preparation_notes = coalesce($3, preparation_notes),
       prepared_at = now(),
       prepared_by = $4,
       updated_by = $4
     where id = $1
     returning to_jsonb(public.%I.*)',
    v_table, v_table, v_table
  ) into v_row using p_record_id, p_draft, p_notes, p_actor;

  return v_row;
end;
$$;

create or replace function public.reopen_content_preparation(
  p_content_type text,
  p_record_id uuid,
  p_reason text,
  p_actor text
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_table text;
  v_row jsonb;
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

  execute format(
    'update public.%I set
       preparation_status = ''needs_revision'',
       status = ''preparing'',
       preparation_version = preparation_version + 1,
       preparation_notes = coalesce($2, preparation_notes),
       updated_by = $3
     where id = $1
     returning to_jsonb(public.%I.*)',
    v_table, v_table
  ) into v_row using p_record_id, p_reason, p_actor;

  if v_row is null then
    raise exception 'Record not found: %', p_record_id;
  end if;
  return v_row;
end;
$$;

create or replace function public.set_channel_readiness(
  p_content_type text,
  p_record_id uuid,
  p_website text,
  p_facebook text,
  p_instagram text,
  p_email text,
  p_actor text
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_table text;
  v_row jsonb;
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

  execute format(
    'update public.%I set
       website_status = coalesce($2, website_status),
       facebook_status = coalesce($3, facebook_status),
       instagram_status = coalesce($4, instagram_status),
       email_status = coalesce($5, email_status),
       updated_by = $6
     where id = $1
     returning to_jsonb(public.%I.*)',
    v_table, v_table
  ) into v_row using p_record_id, p_website, p_facebook, p_instagram, p_email, p_actor;

  if v_row is null then
    raise exception 'Record not found: %', p_record_id;
  end if;
  return v_row;
end;
$$;
