-- ============================================================================
-- Migration 0003: W04B Publishing Subsystem, Atomic Claims & RLS Policies
-- ============================================================================

create table if not exists public.publication_destinations (
  id uuid primary key default gen_random_uuid(),
  destination_code text not null unique,
  name text not null,
  destination_type text not null check (destination_type in ('website', 'social', 'newsletter', 'magazine', 'email')),
  enabled boolean not null default true,
  configuration jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_publication_destinations_updated_at
  before update on public.publication_destinations
  for each row execute function public.set_updated_at();

create table if not exists public.publication_jobs (
  id uuid primary key default gen_random_uuid(),
  content_item_id uuid not null references public.content_items(id) on delete restrict,
  content_revision_id uuid not null references public.content_revisions(id) on delete restrict,
  destination_id uuid not null references public.publication_destinations(id) on delete restrict,
  operation_type text not null check (operation_type in ('create', 'update')),
  status text not null default 'queued'
    check (status in ('queued', 'claimed', 'publishing', 'published', 'failed', 'verification_required', 'cancelled')),
  priority integer not null default 100,
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'not_required', 'rejected')),
  approved_by_user_id uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  claimed_by_agent_id uuid references public.agents(id) on delete set null,
  claimed_at timestamptz,
  claim_expires_at timestamptz,
  blocked_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_publication_jobs_status on public.publication_jobs(status, approval_status);
create index if not exists idx_publication_jobs_item on public.publication_jobs(content_item_id);

create trigger trg_publication_jobs_updated_at
  before update on public.publication_jobs
  for each row execute function public.set_updated_at();

create table if not exists public.publication_attempts (
  id uuid primary key default gen_random_uuid(),
  publication_job_id uuid not null references public.publication_jobs(id) on delete restrict,
  agent_id uuid not null references public.agents(id) on delete restrict,
  run_id uuid references public.agent_runs(id) on delete set null,
  attempt_number integer not null check (attempt_number > 0),
  status text not null check (status in ('started', 'succeeded', 'failed', 'verification_required')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_code text,
  error_message text,
  retryable boolean not null default false,
  execution_notes text,
  result_metadata jsonb not null default '{}'::jsonb,
  unique (publication_job_id, attempt_number)
);

create index if not exists idx_publication_attempts_job on public.publication_attempts(publication_job_id, attempt_number desc);

create table if not exists public.external_content_mappings (
  id uuid primary key default gen_random_uuid(),
  content_item_id uuid not null references public.content_items(id) on delete restrict,
  destination_id uuid not null references public.publication_destinations(id) on delete restrict,
  external_record_id text not null,
  external_url text,
  verified_by_user_id uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  last_published_revision_id uuid references public.content_revisions(id) on delete set null,
  first_published_at timestamptz not null default now(),
  last_published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (content_item_id, destination_id)
);

create trigger trg_external_content_mappings_updated_at
  before update on public.external_content_mappings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Atomic Publication Job Claim Function
-- ----------------------------------------------------------------------------
create or replace function public.claim_publication_job(
  p_job_id uuid,
  p_agent_id uuid,
  p_lease_seconds integer default 300
)
returns setof public.publication_jobs
language plpgsql
security definer
as $$
begin
  return query
  update public.publication_jobs
  set
    status = 'claimed',
    claimed_by_agent_id = p_agent_id,
    claimed_at = now(),
    claim_expires_at = now() + make_interval(secs => p_lease_seconds)
  where id = p_job_id
    and approval_status in ('approved', 'not_required')
    and blocked_reason is null
    and (
      status = 'queued'
      or (status = 'claimed' and claim_expires_at < now())
    )
  returning *;
end;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security (Least-Privilege: Service Role / Authenticated Operators)
-- ----------------------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.workflows enable row level security;
alter table public.workflow_approval_policies enable row level security;
alter table public.agents enable row level security;
alter table public.agent_credentials enable row level security;
alter table public.agent_permissions enable row level security;
alter table public.agent_runs enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.content_items enable row level security;
alter table public.content_revisions enable row level security;
alter table public.event_revisions enable row level security;
alter table public.business_revisions enable row level security;
alter table public.offer_revisions enable row level security;
alter table public.content_sources enable row level security;
alter table public.media_assets enable row level security;
alter table public.content_reviews enable row level security;
alter table public.publication_destinations enable row level security;
alter table public.publication_jobs enable row level security;
alter table public.publication_attempts enable row level security;
alter table public.external_content_mappings enable row level security;

-- Authenticated active human operators can read operational tables via dashboard
create or replace function public.is_active_operator()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.profiles
    where auth_user_id = auth.uid()
      and status = 'active'
  );
$$;

create policy "Active operators read content_items" on public.content_items
  for select to authenticated using (public.is_active_operator());

create policy "Active operators read content_revisions" on public.content_revisions
  for select to authenticated using (public.is_active_operator());

create policy "Active operators read audit_logs" on public.audit_logs
  for select to authenticated using (public.is_active_operator());

create policy "Active operators read notifications" on public.notifications
  for select to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = recipient_user_id and p.auth_user_id = auth.uid() and p.status = 'active'
    )
  );
