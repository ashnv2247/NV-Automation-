-- ============================================================================
-- Migration 0001: Core Identity, RBAC, Agents, Workflows, Audit & Notifications
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Roles & Permissions
-- ----------------------------------------------------------------------------
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('super_admin', 'operations_manager', 'reviewer', 'viewer')),
  display_name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  permission_key text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

-- ----------------------------------------------------------------------------
-- Human Operator Profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  full_name text not null,
  email text not null unique,
  avatar_url text,
  role_id uuid not null references public.roles(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Workflows & Approval Policies
-- ----------------------------------------------------------------------------
create table if not exists public.workflows (
  id uuid primary key default gen_random_uuid(),
  workflow_code text not null unique,
  name text not null,
  description text,
  enabled boolean not null default true,
  configuration jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_workflows_updated_at
  before update on public.workflows
  for each row execute function public.set_updated_at();

create table if not exists public.workflow_approval_policies (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows(id) on delete cascade,
  content_type text not null check (content_type in ('event', 'business', 'offer')),
  approval_required boolean not null default true,
  separate_publication_approval boolean not null default true,
  required_reviewer_role text not null default 'reviewer',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workflow_id, content_type)
);

create trigger trg_workflow_approval_policies_updated_at
  before update on public.workflow_approval_policies
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- External Agents & Machine Credentials
-- ----------------------------------------------------------------------------
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  agent_code text not null unique,
  name text not null,
  description text,
  provider text not null default 'Muse',
  workflow_id uuid not null references public.workflows(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'disabled')),
  last_seen_at timestamptz,
  last_activity_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_agents_workflow on public.agents(workflow_id);
create index if not exists idx_agents_status on public.agents(status);

create trigger trg_agents_updated_at
  before update on public.agents
  for each row execute function public.set_updated_at();

create table if not exists public.agent_credentials (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  credential_prefix text not null,
  secret_hash text not null unique,
  name text not null,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_credentials_agent on public.agent_credentials(agent_id);
create index if not exists idx_agent_credentials_prefix on public.agent_credentials(credential_prefix);

create table if not exists public.agent_permissions (
  agent_id uuid not null references public.agents(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (agent_id, permission_id)
);

-- ----------------------------------------------------------------------------
-- Lightweight Agent Execution Runs (Accountability, not orchestration)
-- ----------------------------------------------------------------------------
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete restrict,
  workflow_id uuid not null references public.workflows(id) on delete restrict,
  task_reference text,
  instructions_summary text,
  status text not null default 'started'
    check (status in ('started', 'in_progress', 'completed', 'failed', 'cancelled')),
  records_created integer not null default 0,
  records_updated integer not null default 0,
  publication_results jsonb not null default '[]'::jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_agent_runs_agent on public.agent_runs(agent_id, started_at desc);

create trigger trg_agent_runs_updated_at
  before update on public.agent_runs
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Immutable Audit Logs
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_type text not null check (actor_type in ('human', 'agent', 'system')),
  actor_id uuid,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  workflow_id uuid references public.workflows(id) on delete set null,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  request_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_resource on public.audit_logs(resource_type, resource_id);
create index if not exists idx_audit_logs_actor on public.audit_logs(actor_type, actor_id);
create index if not exists idx_audit_logs_action on public.audit_logs(action);

create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs is append-only and cannot be modified or deleted';
end;
$$;

create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_mutation();

-- ----------------------------------------------------------------------------
-- In-App & Email Notifications
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid references public.profiles(id) on delete cascade,
  notification_type text not null,
  title text not null,
  message text not null,
  resource_type text,
  resource_id uuid,
  action_url text,
  read_at timestamptz,
  email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'skipped', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient on public.notifications(recipient_user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Idempotency Keys for Retryable Agent API Writes
-- ----------------------------------------------------------------------------
create table if not exists public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  actor_key text not null,
  idempotency_key text not null,
  endpoint text not null,
  request_hash text not null,
  response_status integer not null,
  response_body jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  unique (actor_key, idempotency_key, endpoint)
);
