-- ============================================================================
-- Migration 0010: Simple Magazine Publishing Workflow
-- Flow: Incoming (pending) -> Approved -> Posted to Neighbourhood Voice
-- ============================================================================

create table if not exists public.magazines (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  edition_number integer,
  month text not null,
  year integer not null,
  feature text,
  description text,
  cover_image_url text,
  pdf_url text not null,
  source_url text,

  -- Simple 1-step approval workflow
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  review_notes text,
  approved_at timestamptz,
  approved_by text,

  -- Neighbourhood Voice publication tracking
  is_published boolean not null default false,
  published_url text,
  published_at timestamptz,
  external_record_id text,
  last_publish_error text,

  -- Actor tracking
  created_by text not null default 'human',
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_magazines_status on public.magazines(status);
create index if not exists idx_magazines_published on public.magazines(is_published);
create index if not exists idx_magazines_year_month on public.magazines(year desc, month);

create trigger trg_magazines_updated_at
  before update on public.magazines
  for each row execute function public.set_updated_at();

alter table public.magazines enable row level security;

create policy "Active operators read magazines" on public.magazines
  for select to authenticated using (public.is_active_operator());

