-- ============================================================================
-- Migration 0002: W01 Content Registry, Revisions, Events, Businesses, Offers
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Configurable Lookup Tables
-- ----------------------------------------------------------------------------
create table if not exists public.event_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.event_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.business_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.offer_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Shared Content Registry & Revisions
-- ----------------------------------------------------------------------------
create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('event', 'business', 'offer')),
  current_revision_id uuid,
  approved_revision_id uuid,
  created_by_agent_id uuid references public.agents(id) on delete set null,
  created_by_user_id uuid references public.profiles(id) on delete set null,
  review_status text not null default 'draft'
    check (review_status in ('draft', 'submitted', 'under_review', 'changes_requested', 'approved', 'rejected', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists idx_content_items_type_status on public.content_items(content_type, review_status) where archived_at is null;
create index if not exists idx_content_items_agent on public.content_items(created_by_agent_id);

create trigger trg_content_items_updated_at
  before update on public.content_items
  for each row execute function public.set_updated_at();

create table if not exists public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  content_item_id uuid not null references public.content_items(id) on delete restrict,
  revision_number integer not null check (revision_number > 0),
  submitted_by_agent_id uuid references public.agents(id) on delete set null,
  submitted_by_user_id uuid references public.profiles(id) on delete set null,
  run_id uuid references public.agent_runs(id) on delete set null,
  submission_notes text,
  validation_warnings jsonb not null default '[]'::jsonb,
  duplicate_warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (content_item_id, revision_number)
);

create index if not exists idx_content_revisions_item on public.content_revisions(content_item_id, revision_number desc);

alter table public.content_items
  add constraint fk_content_items_current_revision
  foreign key (current_revision_id) references public.content_revisions(id) on delete set null;

alter table public.content_items
  add constraint fk_content_items_approved_revision
  foreign key (approved_revision_id) references public.content_revisions(id) on delete set null;

-- ----------------------------------------------------------------------------
-- Domain Revision Tables
-- ----------------------------------------------------------------------------
create table if not exists public.business_revisions (
  id uuid primary key default gen_random_uuid(),
  content_revision_id uuid not null unique references public.content_revisions(id) on delete cascade,
  business_name text not null,
  normalized_name text not null,
  slug text not null,
  category_slug text not null,
  subcategory_slug text,
  business_type text,
  short_description text,
  full_description text,
  tags text[] not null default '{}',
  public_email text,
  public_phone text,
  official_website text,
  website_domain text,
  public_contact_name text,
  address_line_1 text,
  address_line_2 text,
  locality text,
  city text,
  state_region text,
  postal_code text,
  country text default 'Australia',
  latitude numeric(10,7),
  longitude numeric(10,7),
  operating_hours jsonb not null default '{}'::jsonb,
  temporary_closure_info text,
  business_status text not null default 'operational' check (business_status in ('operational', 'temporarily_closed', 'permanently_closed')),
  facebook_url text,
  instagram_url text,
  linkedin_url text,
  other_urls text[] not null default '{}',
  logo_media_id uuid,
  cover_media_id uuid,
  gallery_media_ids uuid[] not null default '{}',
  research_notes text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_business_revisions_norm_name on public.business_revisions using gin (normalized_name gin_trgm_ops);
create index if not exists idx_business_revisions_domain on public.business_revisions(website_domain);
create index if not exists idx_business_revisions_locality on public.business_revisions(locality);

create table if not exists public.event_revisions (
  id uuid primary key default gen_random_uuid(),
  content_revision_id uuid not null unique references public.content_revisions(id) on delete cascade,
  title text not null,
  normalized_title text not null,
  slug text not null,
  event_type_slug text not null,
  category_slug text,
  tags text[] not null default '{}',
  short_description text,
  full_description text,
  highlights text[] not null default '{}',
  intended_audience text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  timezone text not null default 'Australia/Melbourne',
  all_day boolean not null default false,
  registration_deadline timestamptz,
  recurrence_info text,
  venue_name text,
  address_line text,
  locality text,
  city text,
  state_region text,
  postal_code text,
  country text default 'Australia',
  latitude numeric(10,7),
  longitude numeric(10,7),
  is_online boolean not null default false,
  online_event_url text,
  organizer_name text,
  related_business_id uuid references public.content_items(id) on delete set null,
  organizer_contact text,
  organizer_website text,
  is_free boolean,
  ticket_price numeric(10,2),
  currency text default 'AUD',
  registration_url text,
  booking_info text,
  featured_media_id uuid,
  additional_media_ids uuid[] not null default '{}',
  research_notes text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint chk_event_dates check (ends_at is null or ends_at >= starts_at)
);

create index if not exists idx_event_revisions_starts_at on public.event_revisions(starts_at);
create index if not exists idx_event_revisions_norm_title on public.event_revisions using gin (normalized_title gin_trgm_ops);
create index if not exists idx_event_revisions_related_biz on public.event_revisions(related_business_id);

create table if not exists public.offer_revisions (
  id uuid primary key default gen_random_uuid(),
  content_revision_id uuid not null unique references public.content_revisions(id) on delete cascade,
  business_content_item_id uuid not null references public.content_items(id) on delete restrict,
  title text not null,
  normalized_title text not null,
  slug text not null,
  offer_type_slug text not null,
  category_slug text,
  short_description text,
  full_description text,
  discount_type text,
  discount_value numeric(10,2),
  original_price numeric(10,2),
  offer_price numeric(10,2),
  currency text default 'AUD',
  promo_code text,
  terms_and_conditions text,
  redemption_instructions text,
  starts_at timestamptz,
  expires_at timestamptz,
  valid_days_hours text,
  availability_notes text,
  featured_media_id uuid,
  supporting_media_ids uuid[] not null default '{}',
  redemption_url text,
  original_offer_url text,
  business_website text,
  research_notes text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint chk_offer_dates check (expires_at is null or starts_at is null or expires_at >= starts_at)
);

create index if not exists idx_offer_revisions_business on public.offer_revisions(business_content_item_id);
create index if not exists idx_offer_revisions_expires_at on public.offer_revisions(expires_at);
create index if not exists idx_offer_revisions_norm_title on public.offer_revisions using gin (normalized_title gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- Sources, Media Assets & Human Reviews
-- ----------------------------------------------------------------------------
create table if not exists public.content_sources (
  id uuid primary key default gen_random_uuid(),
  content_revision_id uuid not null references public.content_revisions(id) on delete cascade,
  source_url text not null,
  source_title text,
  source_type text not null default 'official_website'
    check (source_type in ('official_website', 'social_media', 'directory', 'press_release', 'manual_entry', 'other')),
  publisher_name text,
  accessed_at timestamptz not null default now(),
  published_at timestamptz,
  verification_status text not null default 'agent_reported'
    check (verification_status in ('agent_reported', 'human_verified', 'uncertain')),
  verification_notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_content_sources_revision on public.content_sources(content_revision_id);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  content_revision_id uuid references public.content_revisions(id) on delete set null,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  storage_path text not null unique,
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  width integer,
  height integer,
  source_url text,
  usage_rights text not null default 'unknown'
    check (usage_rights in ('authorized', 'creative_commons', 'owner_provided', 'editorial_fair_use', 'unknown')),
  uploaded_by_agent_id uuid references public.agents(id) on delete set null,
  uploaded_by_user_id uuid references public.profiles(id) on delete set null,
  upload_status text not null default 'pending' check (upload_status in ('pending', 'completed', 'failed')),
  created_at timestamptz not null default now()
);

create table if not exists public.content_reviews (
  id uuid primary key default gen_random_uuid(),
  content_item_id uuid not null references public.content_items(id) on delete restrict,
  content_revision_id uuid not null references public.content_revisions(id) on delete restrict,
  decision text not null check (decision in ('under_review', 'approved', 'rejected', 'changes_requested', 'policy_auto_approved')),
  reviewer_user_id uuid references public.profiles(id) on delete set null,
  is_policy_auto_approved boolean not null default false,
  feedback text,
  rejection_reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_content_reviews_item on public.content_reviews(content_item_id, created_at desc);
