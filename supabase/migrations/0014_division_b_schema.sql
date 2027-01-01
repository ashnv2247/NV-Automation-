-- ============================================================================
-- Migration 0014: Division B (Social Media & Content) — 6-Table Foundation
-- Schema:     social_media (isolated from public / Division A / Division C)
-- Project:    nvAutomaiton (ycufxocevruavnwxfzvy)
-- Status:     Version-controlled migration — DO NOT apply to live DB without
--             designated migration-owner approval and PostgREST exposure.
-- ============================================================================

create schema if not exists social_media;

-- ----------------------------------------------------------------------------
-- Shared Trigger Helpers
-- ----------------------------------------------------------------------------
create or replace function social_media.set_updated_at()
returns trigger
language plpgsql
set search_path = social_media, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function social_media.prevent_activity_log_mutation()
returns trigger
language plpgsql
set search_path = social_media, pg_temp
as $$
begin
  raise exception 'social_media.activity_logs is append-only and cannot be modified or deleted';
end;
$$;

create or replace function social_media.prevent_campaign_snapshot_mutation()
returns trigger
language plpgsql
set search_path = social_media, pg_temp
as $$
begin
  if new.campaign_snapshot is distinct from old.campaign_snapshot then
    raise exception 'social_media.campaign_runs.campaign_snapshot is immutable once created';
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. social_media.campaigns — Reusable human-managed campaign definitions
-- ----------------------------------------------------------------------------
create table if not exists social_media.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  description text,
  campaign_type text not null check (campaign_type in ('social', 'newsletter')),
  requirements jsonb not null default '{}'::jsonb
    check (jsonb_typeof(requirements) = 'object'),
  platforms text[] not null default '{}'::text[]
    check (platforms <@ array['facebook', 'instagram', 'newsletter']::text[]),
  instructions text,
  status text not null default 'draft'
    check (status in ('draft', 'active', 'paused', 'archived')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_divb_campaigns_updated_at on social_media.campaigns;
create trigger trg_divb_campaigns_updated_at
  before update on social_media.campaigns
  for each row execute function social_media.set_updated_at();

create index if not exists idx_divb_campaigns_status
  on social_media.campaigns (status, updated_at desc);

-- ----------------------------------------------------------------------------
-- 2. social_media.campaign_runs — Individual executions & plans (B1 / B4)
-- ----------------------------------------------------------------------------
create table if not exists social_media.campaign_runs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references social_media.campaigns(id) on delete restrict,
  campaign_snapshot jsonb not null
    check (jsonb_typeof(campaign_snapshot) = 'object'),
  plan jsonb check (plan is null or jsonb_typeof(plan) = 'object'),
  plan_version integer not null default 0 check (plan_version >= 0),
  coverage_start date not null,
  coverage_end date not null,
  status text not null default 'pending_planning'
    check (status in (
      'pending_planning',
      'planning',
      'insufficient_content',
      'pending_plan_review',
      'plan_needs_revision',
      'creating_content',
      'pending_content_review',
      'completed',
      'failed',
      'cancelled'
    )),
  review_feedback text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  approved_plan_version integer check (approved_plan_version is null or approved_plan_version > 0),
  claimed_by text,
  claim_token uuid,
  lease_expires_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_retry_at timestamptz,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_divb_runs_dates check (coverage_end >= coverage_start),
  constraint chk_divb_runs_revision_feedback check (
    status <> 'plan_needs_revision' or length(btrim(coalesce(review_feedback, ''))) > 0
  ),
  constraint chk_divb_runs_approved_plan check (
    status not in ('creating_content', 'pending_content_review', 'completed')
    or (
      approved_plan_version is not null
      and approved_plan_version = plan_version
      and reviewed_by is not null
    )
  )
);

drop trigger if exists trg_divb_runs_updated_at on social_media.campaign_runs;
create trigger trg_divb_runs_updated_at
  before update on social_media.campaign_runs
  for each row execute function social_media.set_updated_at();

drop trigger if exists trg_divb_runs_snapshot_immutable on social_media.campaign_runs;
create trigger trg_divb_runs_snapshot_immutable
  before update on social_media.campaign_runs
  for each row execute function social_media.prevent_campaign_snapshot_mutation();

create index if not exists idx_divb_runs_campaign
  on social_media.campaign_runs (campaign_id, created_at desc);

create index if not exists idx_divb_runs_work_queue
  on social_media.campaign_runs (status, next_retry_at, lease_expires_at)
  where status in ('pending_planning', 'plan_needs_revision', 'planning', 'creating_content');

-- ----------------------------------------------------------------------------
-- 3. social_media.posts — Social media deliverables (Lisa B2 / B3)
-- ----------------------------------------------------------------------------
create table if not exists social_media.posts (
  id uuid primary key default gen_random_uuid(),
  campaign_run_id uuid not null references social_media.campaign_runs(id) on delete restrict,
  deliverable_key text not null check (length(btrim(deliverable_key)) > 0),
  plan_version integer not null check (plan_version > 0),
  title text,
  content_type text not null check (length(btrim(content_type)) > 0),
  source_references jsonb not null default '[]'::jsonb
    check (jsonb_typeof(source_references) = 'array'),
  captions jsonb not null default '{}'::jsonb
    check (jsonb_typeof(captions) = 'object'),
  media jsonb not null default '[]'::jsonb
    check (jsonb_typeof(media) = 'array'),
  hashtags text[] not null default '{}'::text[],
  status text not null default 'pending'
    check (status in (
      'pending',
      'preparing',
      'pending_review',
      'needs_revision',
      'approved',
      'published',
      'failed',
      'cancelled'
    )),
  version integer not null default 0 check (version >= 0),
  approved_version integer check (approved_version is null or approved_version > 0),
  review_feedback text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  claimed_by text,
  claim_token uuid,
  lease_expires_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_retry_at timestamptz,
  error_message text,
  scheduled_at timestamptz,
  distribution jsonb not null default '{}'::jsonb
    check (jsonb_typeof(distribution) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_divb_posts_run_deliverable unique (campaign_run_id, deliverable_key),
  constraint chk_divb_posts_revision_feedback check (
    status <> 'needs_revision' or length(btrim(coalesce(review_feedback, ''))) > 0
  ),
  constraint chk_divb_posts_review_ready check (
    status not in ('pending_review', 'approved', 'published')
    or (version > 0 and length(btrim(coalesce(title, ''))) > 0)
  ),
  constraint chk_divb_posts_approved check (
    status not in ('approved', 'published')
    or (
      approved_version is not null
      and approved_version = version
      and reviewed_by is not null
    )
  )
);

drop trigger if exists trg_divb_posts_updated_at on social_media.posts;
create trigger trg_divb_posts_updated_at
  before update on social_media.posts
  for each row execute function social_media.set_updated_at();

create index if not exists idx_divb_posts_run
  on social_media.posts (campaign_run_id, status);

create index if not exists idx_divb_posts_work_queue
  on social_media.posts (status, next_retry_at, lease_expires_at)
  where status in ('pending', 'preparing', 'needs_revision', 'pending_review');

create index if not exists idx_divb_posts_scheduled
  on social_media.posts (scheduled_at)
  where scheduled_at is not null;

-- ----------------------------------------------------------------------------
-- 4. social_media.newsletters — Newsletter drafts & revisions (Olivia B5)
-- ----------------------------------------------------------------------------
create table if not exists social_media.newsletters (
  id uuid primary key default gen_random_uuid(),
  campaign_run_id uuid not null references social_media.campaign_runs(id) on delete restrict,
  deliverable_key text not null check (length(btrim(deliverable_key)) > 0),
  plan_version integer not null check (plan_version > 0),
  subject text,
  preview_text text,
  source_references jsonb not null default '[]'::jsonb
    check (jsonb_typeof(source_references) = 'array'),
  content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(content) = 'object'),
  media jsonb not null default '[]'::jsonb
    check (jsonb_typeof(media) = 'array'),
  html_content text,
  plain_text text,
  audience_reference text,
  status text not null default 'pending'
    check (status in (
      'pending',
      'preparing',
      'pending_review',
      'needs_revision',
      'approved',
      'published',
      'failed',
      'cancelled'
    )),
  version integer not null default 0 check (version >= 0),
  approved_version integer check (approved_version is null or approved_version > 0),
  review_feedback text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  claimed_by text,
  claim_token uuid,
  lease_expires_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_retry_at timestamptz,
  error_message text,
  distribution jsonb not null default '{}'::jsonb
    check (jsonb_typeof(distribution) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_divb_newsletters_run_deliverable unique (campaign_run_id, deliverable_key),
  constraint chk_divb_newsletters_revision_feedback check (
    status <> 'needs_revision' or length(btrim(coalesce(review_feedback, ''))) > 0
  ),
  constraint chk_divb_newsletters_review_ready check (
    status not in ('pending_review', 'approved', 'published')
    or (version > 0 and length(btrim(coalesce(subject, ''))) > 0)
  ),
  constraint chk_divb_newsletters_approved check (
    status not in ('approved', 'published')
    or (
      approved_version is not null
      and approved_version = version
      and reviewed_by is not null
    )
  )
);

drop trigger if exists trg_divb_newsletters_updated_at on social_media.newsletters;
create trigger trg_divb_newsletters_updated_at
  before update on social_media.newsletters
  for each row execute function social_media.set_updated_at();

create index if not exists idx_divb_newsletters_run
  on social_media.newsletters (campaign_run_id, status);

create index if not exists idx_divb_newsletters_work_queue
  on social_media.newsletters (status, next_retry_at, lease_expires_at)
  where status in ('pending', 'preparing', 'needs_revision', 'pending_review');

-- ----------------------------------------------------------------------------
-- 5. social_media.employees — Identity & metadata for Harper, Lisa, Olivia
-- ----------------------------------------------------------------------------
create table if not exists social_media.employees (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) > 0),
  role text not null check (length(btrim(role)) > 0),
  avatar_url text,
  description text,
  assigned_jobs text[] not null default '{}'::text[]
    check (assigned_jobs <@ array['B1', 'B2', 'B3', 'B4', 'B5']::text[]),
  skills jsonb not null default '[]'::jsonb
    check (jsonb_typeof(skills) = 'array'),
  gemini_job_references jsonb not null default '{}'::jsonb
    check (jsonb_typeof(gemini_job_references) = 'object'),
  status text not null default 'active'
    check (status in ('active', 'paused', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_divb_employees_updated_at on social_media.employees;
create trigger trg_divb_employees_updated_at
  before update on social_media.employees
  for each row execute function social_media.set_updated_at();

-- Seed the 3 Division B employees (no fabricated Gemini job IDs or credentials)
insert into social_media.employees (name, role, description, assigned_jobs, skills, gemini_job_references, status)
values
  (
    'Harper',
    'Campaign Planner',
    'Reviews campaign requirements, selects eligible Division A records, detects duplicates and shortages, and submits structured campaign plans for human approval.',
    array['B1']::text[],
    '[{"name":"Campaign planning"},{"name":"Local content eligibility"},{"name":"Allocation & duplicate checks"},{"name":"Shortage reporting"}]'::jsonb,
    '{}'::jsonb,
    'active'
  ),
  (
    'Lisa',
    'Social Media Manager',
    'Produces Facebook and Instagram captions, hashtags, accessibility alt text, and Cloudinary creative assets from approved campaign plans, and processes requested post revisions.',
    array['B2', 'B3']::text[],
    '[{"name":"Neighbourhood Voice branding"},{"name":"Facebook & Instagram captions"},{"name":"Cloudinary creative assets"},{"name":"Accessibility & factual checks"},{"name":"Human feedback revisions"}]'::jsonb,
    '{}'::jsonb,
    'active'
  ),
  (
    'Olivia',
    'Newsletter Manager',
    'Plans newsletter editions independently from social campaigns, drafts structured sections, HTML, and plain text from approved plans, and handles draft revisions.',
    array['B4', 'B5']::text[],
    '[{"name":"Newsletter editorial selection"},{"name":"Newsletter planning"},{"name":"Newsletter writing & layout"},{"name":"HTML & plain-text formatting"},{"name":"Human feedback revisions"}]'::jsonb,
    '{}'::jsonb,
    'active'
  )
on conflict (name) do update
  set role = excluded.role,
      description = excluded.description,
      assigned_jobs = excluded.assigned_jobs,
      skills = excluded.skills;

-- ----------------------------------------------------------------------------
-- 6. social_media.activity_logs — Immutable unified operational & audit log
-- ----------------------------------------------------------------------------
create table if not exists social_media.activity_logs (
  id uuid primary key default gen_random_uuid(),
  campaign_run_id uuid references social_media.campaign_runs(id) on delete restrict,
  employee_id uuid references social_media.employees(id) on delete set null,
  actor_type text not null check (actor_type in ('human', 'agent', 'system')),
  actor_id text not null check (length(btrim(actor_id)) > 0),
  job_code text check (job_code is null or job_code in ('B1', 'B2', 'B3', 'B4', 'B5')),
  action text not null check (length(btrim(action)) > 0),
  entity_type text not null check (entity_type in (
    'campaign',
    'campaign_run',
    'post',
    'newsletter',
    'employee',
    'notification'
  )),
  entity_id uuid not null,
  entity_version integer,
  execution_id text,
  idempotency_key text,
  status text not null check (status in ('info', 'succeeded', 'failed', 'pending', 'skipped')),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);

drop trigger if exists trg_divb_activity_logs_immutable on social_media.activity_logs;
create trigger trg_divb_activity_logs_immutable
  before update or delete on social_media.activity_logs
  for each row execute function social_media.prevent_activity_log_mutation();

create unique index if not exists uq_divb_activity_logs_idempotency
  on social_media.activity_logs (idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_divb_activity_run
  on social_media.activity_logs (campaign_run_id, created_at desc);

create index if not exists idx_divb_activity_entity
  on social_media.activity_logs (entity_type, entity_id, created_at desc);

create index if not exists idx_divb_activity_employee
  on social_media.activity_logs (employee_id, created_at desc);

create index if not exists idx_divb_activity_action
  on social_media.activity_logs (action, status, created_at desc);
