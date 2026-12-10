-- ============================================================================
-- Migration 0004: Simplified Canonical Database-Centric Model & Storage Bucket
-- Preserves all existing tables; introduces canonical events & businesses
-- tables with 3-stage workflow statuses and independent publication tracking.
-- ============================================================================

-- 1. Canonical Events Table (One canonical record per event)
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  category text not null default 'community',
  event_type text not null default 'community-event',
  event_date date,
  start_time text,
  end_time text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  timezone text not null default 'Australia/Sydney',
  venue text,
  address text,
  suburb text,
  organizer text,
  contact_information text,
  ticket_url text,
  is_free boolean not null default true,
  ticket_price numeric(10,2),
  booking_info text,
  tags text[] not null default '{}',
  source_url text,
  image_url text,
  image_path text,

  -- 3-Stage Workflow State (Screening -> Content Preparation -> Ready to Publish)
  status text not null default 'pending_screening'
    check (status in ('pending_screening', 'rejected', 'accepted', 'preparing', 'ready_to_publish')),
  review_notes text,
  approved_at timestamptz,
  approved_by text,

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

  constraint chk_canonical_events_dates check (ends_at is null or ends_at >= starts_at)
);

create index if not exists idx_canonical_events_status on public.events(status);
create index if not exists idx_canonical_events_published on public.events(is_published);
create index if not exists idx_canonical_events_category on public.events(category);
create index if not exists idx_canonical_events_starts_at on public.events(starts_at);

create trigger trg_canonical_events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- 2. Canonical Business Profiles Table (One canonical record per business)
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  slug text not null unique,
  description text,
  business_category text not null default 'eats',
  subcategory text,
  address text,
  suburb text,
  phone text,
  email text,
  website_url text,
  operating_hours text,
  contact_name text,
  facebook_url text,
  instagram_url text,
  linkedin_url text,
  tags text[] not null default '{}',
  source_url text,
  image_url text,
  image_path text,

  -- 3-Stage Workflow State
  status text not null default 'pending_screening'
    check (status in ('pending_screening', 'rejected', 'accepted', 'preparing', 'ready_to_publish')),
  review_notes text,
  approved_at timestamptz,
  approved_by text,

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
  updated_at timestamptz not null default now()
);

create index if not exists idx_canonical_businesses_status on public.businesses(status);
create index if not exists idx_canonical_businesses_published on public.businesses(is_published);
create index if not exists idx_canonical_businesses_category on public.businesses(business_category);

create trigger trg_canonical_businesses_updated_at
  before update on public.businesses
  for each row execute function public.set_updated_at();

-- 3. RLS Policies for Canonical Tables (Least-Privilege: Service Role + Authenticated Operators)
alter table public.events enable row level security;
alter table public.businesses enable row level security;

create policy "Active operators read canonical events" on public.events
  for select to authenticated using (public.is_active_operator());

create policy "Active operators read canonical businesses" on public.businesses
  for select to authenticated using (public.is_active_operator());

-- 4. Supabase Storage Bucket for Actual Image Files (events/{id}/{file}, businesses/{id}/{file})
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ops-media',
  'ops-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
