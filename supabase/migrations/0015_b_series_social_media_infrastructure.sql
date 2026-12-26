-- ============================================================================
-- Migration 0015: B-Series Social Media Automation Infrastructure
-- Zero new tables. Extends social_media_posts, review_batches, review_decisions,
-- and registers B1-B11 Gemini agents in public.agents.
-- ============================================================================

-- 1. Extend public.social_media_posts for B-Series planning, preparation, QA & audit
alter table public.social_media_posts
  add column if not exists content_type text,
  add column if not exists content_date date,
  add column if not exists assigned_agent text,
  add column if not exists source_records jsonb not null default '[]'::jsonb,
  add column if not exists preparation_status text,
  add column if not exists preparation_draft jsonb,
  add column if not exists preparation_version integer not null default 0,
  add column if not exists qa_score integer,
  add column if not exists qa_feedback text,
  add column if not exists created_by text,
  add column if not exists updated_by text,
  add column if not exists prepared_at timestamptz,
  add column if not exists prepared_by text,
  add column if not exists qa_completed_at timestamptz,
  add column if not exists qa_completed_by text;

-- Safe constraints (preserve legacy rows where B-Series columns may be NULL)
alter table public.social_media_posts
  drop constraint if exists social_media_posts_content_type_check;
alter table public.social_media_posts
  add constraint social_media_posts_content_type_check
  check (
    content_type is null or content_type in (
      'daily_planner',
      'budget_guide',
      'themed_guide',
      'weekend_planner',
      'local_offers',
      'featured_event',
      'business_spotlight',
      'magazine_promotion'
    )
  );

alter table public.social_media_posts
  drop constraint if exists social_media_posts_preparation_status_check;
alter table public.social_media_posts
  add constraint social_media_posts_preparation_status_check
  check (
    preparation_status is null or preparation_status in (
      'pending',
      'in_progress',
      'pending_qa',
      'needs_revision',
      'ready',
      'failed'
    )
  );

alter table public.social_media_posts
  drop constraint if exists social_media_posts_qa_score_check;
alter table public.social_media_posts
  add constraint social_media_posts_qa_score_check
  check (qa_score is null or (qa_score >= 0 and qa_score <= 100));

alter table public.social_media_posts
  drop constraint if exists social_media_posts_preparation_version_check;
alter table public.social_media_posts
  add constraint social_media_posts_preparation_version_check
  check (preparation_version >= 0);

alter table public.social_media_posts
  drop constraint if exists social_media_posts_assigned_agent_check;
alter table public.social_media_posts
  add constraint social_media_posts_assigned_agent_check
  check (
    assigned_agent is null or assigned_agent in (
      'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11'
    )
  );

-- Targeted workflow indexes
create index if not exists idx_social_media_posts_assigned_agent
  on public.social_media_posts(assigned_agent);
create index if not exists idx_social_media_posts_preparation_status
  on public.social_media_posts(preparation_status);
create index if not exists idx_social_media_posts_content_date
  on public.social_media_posts(content_date);
create index if not exists idx_social_media_posts_workflow_queue
  on public.social_media_posts(assigned_agent, preparation_status, status);

-- 2. Extend review_batches and review_decisions for social_media
alter table public.review_batches
  drop constraint if exists review_batches_batch_type_check;
alter table public.review_batches
  add constraint review_batches_batch_type_check
  check (batch_type in ('daily_content', 'magazine', 'social_media'));

alter table public.review_decisions
  drop constraint if exists review_decisions_content_type_check;
alter table public.review_decisions
  add constraint review_decisions_content_type_check
  check (content_type in ('event', 'business', 'offer', 'magazine', 'social_media'));

-- 3. Idempotent registration of B1-B11 Gemini agents in public.agents
insert into public.agents (
  agent_code,
  name,
  description,
  provider,
  status,
  workflow_code,
  permissions
)
values
  (
    'B1',
    'Social Media Planning & Coordination Agent',
    'Identify suitable social media content opportunities from published Neighbourhood Voice records and schedule B2-B9 poster creation.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'social.read', 'social.plan']
  ),
  (
    'B2',
    'Daily Community Planner Agent',
    'Create daily community event planner posters (T01) for Facebook and Instagram.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B3',
    'Budget Guide Agent',
    'Create free and paid local activity guide posters (T02).',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B4',
    'Themed Editorial Guide Agent',
    'Create themed editorial guide posters (T03) highlighting curated local stories and events.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B5',
    'Weekend Planner Agent',
    'Create weekend activity guide posters (T04) for Sydney Eastern Suburbs.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B6',
    'Local Offers & Deals Agent',
    'Create promotional offer and deal posters (T05) from verified Neighbourhood Voice offers.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B7',
    'Featured Event Agent',
    'Create individual featured event spotlight posters (T06).',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B8',
    'Local Business Spotlight Agent',
    'Create local business spotlight posters (T07) from published business profiles.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B9',
    'Magazine Promotion Agent',
    'Create monthly magazine promotional posters (T08) from published Neighbourhood Voice editions.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'media.read', 'media.upload', 'social.read', 'social.prepare']
  ),
  (
    'B10',
    'Independent Social Media QA Agent',
    'Independently verify poster quality, factual accuracy, branding, and rendering (95/100 threshold).',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'businesses.read', 'offers.read', 'social.read', 'social.qa']
  ),
  (
    'B11',
    'Social Media Review Coordination Agent',
    'Group QA-approved social media posts into Human Review batches and coordinate notifications.',
    'Gemini',
    'active',
    'B_SOCIAL',
    array['events.read', 'social.read', 'social.coordinate']
  )
on conflict (agent_code) do update
set
  name = excluded.name,
  description = excluded.description,
  provider = excluded.provider,
  workflow_code = excluded.workflow_code,
  permissions = excluded.permissions;
