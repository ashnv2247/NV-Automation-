-- ============================================================================
-- Migration 0013: Human Review Batches & Persistent Review Decisions
-- Supports batch-grouped human review across events, businesses, offers,
-- and magazines without duplicating canonical content tables.
-- ============================================================================

create table if not exists public.review_batches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  batch_type text not null default 'daily_content'
    check (batch_type in ('daily_content', 'magazine')),
  review_status text not null default 'awaiting_review'
    check (review_status in (
      'awaiting_review',
      'in_review',
      'ready_to_publish',
      'publishing',
      'partially_published',
      'completed',
      'requires_attention',
      'archived'
    )),
  geographic_scope text,
  qa_completed_at timestamptz,
  notification_sent_at timestamptz,
  completed_at timestamptz,
  notes text,
  created_by text not null default 'system',
  completed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_review_batches_status on public.review_batches(review_status);
create index if not exists idx_review_batches_type on public.review_batches(batch_type);
create index if not exists idx_review_batches_created_at on public.review_batches(created_at desc);

drop trigger if exists trg_review_batches_updated_at on public.review_batches;
create trigger trg_review_batches_updated_at
  before update on public.review_batches
  for each row execute function public.set_updated_at();

create table if not exists public.review_decisions (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.review_batches(id) on delete cascade,
  content_type text not null check (content_type in ('event', 'business', 'offer', 'magazine')),
  record_id uuid not null,
  decision text not null check (decision in ('approved', 'rejected', 'revision_requested', 'deferred')),
  reviewed_version integer not null default 0,
  reviewer_id uuid references public.profiles(id) on delete set null,
  reviewer_name text,
  rejection_reason text,
  review_notes text,
  reviewed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, content_type, record_id)
);

create index if not exists idx_review_decisions_batch on public.review_decisions(batch_id);
create index if not exists idx_review_decisions_record on public.review_decisions(content_type, record_id);

drop trigger if exists trg_review_decisions_updated_at on public.review_decisions;
create trigger trg_review_decisions_updated_at
  before update on public.review_decisions
  for each row execute function public.set_updated_at();

alter table public.review_batches enable row level security;
alter table public.review_decisions enable row level security;

drop policy if exists "Active operators read review_batches" on public.review_batches;
create policy "Active operators read review_batches" on public.review_batches
  for select to authenticated using (public.is_active_operator());

drop policy if exists "Active operators read review_decisions" on public.review_decisions;
create policy "Active operators read review_decisions" on public.review_decisions
  for select to authenticated using (public.is_active_operator());

grant all on table public.review_batches, public.review_decisions to service_role;
grant select on table public.review_batches, public.review_decisions to authenticated;

grant all on table public.review_batches, public.review_decisions to service_role;
grant select on table public.review_batches, public.review_decisions to authenticated;
