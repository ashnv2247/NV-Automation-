-- ============================================================================
-- Migration 0016: Division B — RLS Policies, Least-Privilege Grants & View
-- Note: After applying migrations 0014–0016, expose `social_media` in
--       Supabase Project Settings -> Data API -> Exposed schemas.
-- ============================================================================

-- 1. Enable RLS on all 6 tables
alter table social_media.campaigns enable row level security;
alter table social_media.campaign_runs enable row level security;
alter table social_media.posts enable row level security;
alter table social_media.newsletters enable row level security;
alter table social_media.employees enable row level security;
alter table social_media.activity_logs enable row level security;

-- 2. Revoke default/anon access
revoke all on schema social_media from public, anon;
revoke all on all tables in schema social_media from public, anon;
revoke all on all functions in schema social_media from public, anon;

-- 3. Schema usage for authenticated operators & trusted server role
grant usage on schema social_media to authenticated, service_role;

-- 4. Table grants (least privilege: humans SELECT via RLS; mutations via RPCs/API)
grant select on
  social_media.campaigns,
  social_media.campaign_runs,
  social_media.posts,
  social_media.newsletters,
  social_media.employees,
  social_media.activity_logs
to authenticated;

grant insert, update on social_media.campaigns to authenticated;

grant all on
  social_media.campaigns,
  social_media.campaign_runs,
  social_media.posts,
  social_media.newsletters,
  social_media.employees
to service_role;

-- activity_logs is append-only even for service_role (also blocked by trigger)
grant select, insert on social_media.activity_logs to service_role;

-- 5. RLS Read Policies (active authenticated operators only)
drop policy if exists "Active operators read campaigns" on social_media.campaigns;
create policy "Active operators read campaigns" on social_media.campaigns
  for select to authenticated using (social_media.is_active_operator());

drop policy if exists "Campaign managers insert campaigns" on social_media.campaigns;
create policy "Campaign managers insert campaigns" on social_media.campaigns
  for insert to authenticated
  with check (
    social_media.can_manage_campaigns()
    and created_by = social_media.current_operator_profile_id()
  );

drop policy if exists "Campaign managers update campaigns" on social_media.campaigns;
create policy "Campaign managers update campaigns" on social_media.campaigns
  for update to authenticated
  using (social_media.can_manage_campaigns())
  with check (social_media.can_manage_campaigns());

drop policy if exists "Active operators read campaign_runs" on social_media.campaign_runs;
create policy "Active operators read campaign_runs" on social_media.campaign_runs
  for select to authenticated using (social_media.is_active_operator());

drop policy if exists "Active operators read posts" on social_media.posts;
create policy "Active operators read posts" on social_media.posts
  for select to authenticated using (social_media.is_active_operator());

drop policy if exists "Active operators read newsletters" on social_media.newsletters;
create policy "Active operators read newsletters" on social_media.newsletters
  for select to authenticated using (social_media.is_active_operator());

drop policy if exists "Active operators read employees" on social_media.employees;
create policy "Active operators read employees" on social_media.employees
  for select to authenticated using (social_media.is_active_operator());

drop policy if exists "Active operators read activity_logs" on social_media.activity_logs;
create policy "Active operators read activity_logs" on social_media.activity_logs
  for select to authenticated using (social_media.is_active_operator());

-- 6. Function EXECUTE grants
-- Auth helpers used in RLS
grant execute on function
  social_media.current_operator_role(),
  social_media.current_operator_profile_id(),
  social_media.is_active_operator(),
  social_media.can_manage_campaigns(),
  social_media.can_review_content()
to authenticated, service_role;

-- Human-only approval & cancellation RPCs (never executable without human auth.uid() session)
grant execute on function
  social_media.review_campaign_plan(uuid, integer, text, text, text),
  social_media.review_post(uuid, integer, text, text, text),
  social_media.review_newsletter(uuid, integer, text, text, text),
  social_media.cancel_campaign_run(uuid, text, text)
to authenticated;

-- Agent RPCs (server-side / scoped agent route only)
grant execute on function
  social_media.validate_source_references(jsonb),
  social_media.employee_id_for_job(text),
  social_media.claim_campaign_run(text, text, integer),
  social_media.submit_campaign_plan(uuid, uuid, jsonb, boolean, text, text, text),
  social_media.claim_deliverable(text, text, text, integer),
  social_media.submit_deliverable(text, uuid, uuid, jsonb, text, text, text),
  social_media.fail_claim(text, uuid, uuid, text, boolean, text, text)
to service_role;

-- 7. Single read-only helper view over verified eligible Division A sources
create or replace view social_media.v_eligible_sources
with (security_invoker = true)
as
  select
    'event'::text as source_type,
    e.id as source_id,
    e.title as title,
    coalesce(e.short_description, e.description) as summary,
    e.category as category,
    e.suburb as suburb,
    e.starts_at as relevant_start_at,
    e.ends_at as relevant_end_at,
    e.published_url as published_url,
    coalesce(e.permanent_image_url, e.image_url) as image_url,
    e.tags as tags,
    e.updated_at as updated_at
  from public.events e
  where e.status = 'approved'
    and e.is_published = true

  union all

  select
    'business'::text as source_type,
    b.id as source_id,
    b.business_name as title,
    coalesce(b.short_description, b.description) as summary,
    b.business_category as category,
    b.suburb as suburb,
    null::timestamptz as relevant_start_at,
    null::timestamptz as relevant_end_at,
    b.published_url as published_url,
    coalesce(b.permanent_image_url, b.image_url) as image_url,
    b.tags as tags,
    b.updated_at as updated_at
  from public.businesses b
  where b.status = 'approved'
    and b.is_published = true

  union all

  select
    'offer'::text as source_type,
    o.id as source_id,
    o.title as title,
    coalesce(o.short_description, o.description) as summary,
    o.category as category,
    o.suburb as suburb,
    o.starts_at as relevant_start_at,
    o.expires_at as relevant_end_at,
    o.published_url as published_url,
    coalesce(o.permanent_image_url, o.image_url) as image_url,
    o.tags as tags,
    o.updated_at as updated_at
  from public.offers o
  where o.status = 'approved'
    and o.is_published = true
    and (o.expires_at is null or o.expires_at >= now())

  union all

  select
    'magazine'::text as source_type,
    m.id as source_id,
    m.title as title,
    m.feature as summary,
    'magazine'::text as category,
    null::text as suburb,
    null::timestamptz as relevant_start_at,
    null::timestamptz as relevant_end_at,
    m.published_url as published_url,
    m.cover_image_url as image_url,
    '{}'::text[] as tags,
    m.updated_at as updated_at
  from public.magazines m
  where m.status = 'approved'
    and m.is_published = true;

grant select on social_media.v_eligible_sources to authenticated, service_role;
