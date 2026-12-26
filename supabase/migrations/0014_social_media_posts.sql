-- ============================================================================
-- Migration 0014: Social Media Posts Storage & Human Review
-- Single standalone table for Facebook & Instagram post drafts and review state.
-- ============================================================================

create table if not exists public.social_media_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text not null default '',
  hashtags text[] not null default '{}',
  platform text not null check (platform in ('Facebook', 'Instagram')),
  media_urls text[] not null default '{}',
  source_url text,
  batch_id uuid references public.review_batches(id) on delete set null,
  status text not null default 'Pending Review'
    check (status in (
      'Pending Review',
      'Approved',
      'Needs Revision',
      'Rejected',
      'Published'
    )),
  review_feedback text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  published_url text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_social_media_posts_status on public.social_media_posts(status);
create index if not exists idx_social_media_posts_platform on public.social_media_posts(platform);
create index if not exists idx_social_media_posts_batch_id on public.social_media_posts(batch_id);
create index if not exists idx_social_media_posts_created_at on public.social_media_posts(created_at desc);

drop trigger if exists trg_social_media_posts_updated_at on public.social_media_posts;
create trigger trg_social_media_posts_updated_at
  before update on public.social_media_posts
  for each row execute function public.set_updated_at();

alter table public.social_media_posts enable row level security;

drop policy if exists "Active operators read social_media_posts" on public.social_media_posts;
create policy "Active operators read social_media_posts" on public.social_media_posts
  for select to authenticated using (public.is_active_operator());

drop policy if exists "Active operators update social_media_posts" on public.social_media_posts;
create policy "Active operators update social_media_posts" on public.social_media_posts
  for update to authenticated
  using (public.is_active_operator())
  with check (public.is_active_operator());

grant all on table public.social_media_posts to service_role;
grant select, update on table public.social_media_posts to authenticated;
