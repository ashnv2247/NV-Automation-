-- ============================================================================
-- Migration 0011: Standalone Tables & Status-Column Cleanup
-- Unifies events, businesses, offers, magazines onto standalone tables with
-- status in ('pending', 'preparing', 'approved', 'rejected') and drops all
-- legacy W01/W04B/Stage 2/RBAC/audit tables, views, and RPCs.
-- ============================================================================

-- 1. Migrate profiles.role and agents.permissions before dropping RBAC/workflow tables
alter table public.profiles add column if not exists role text not null default 'viewer';
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'roles')
     and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'role_id') then
    update public.profiles p
    set role = coalesce(r.name, 'viewer')
    from public.roles r
    where p.role_id = r.id;
  end if;
end $$;

alter table public.profiles drop column if exists role_id cascade;

create or replace function public.outreach_operator_role()
returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select p.role from public.profiles p
  where p.auth_user_id = (select auth.uid()) and p.status = 'active'
  limit 1
$$;

alter table public.agents add column if not exists permissions text[] not null default '{}';
alter table public.agents add column if not exists workflow_code text not null default 'W01';
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'workflows')
     and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agents' and column_name = 'workflow_id') then
    update public.agents a
    set workflow_code = coalesce(w.workflow_code, 'W01')
    from public.workflows w
    where a.workflow_id = w.id;
  end if;

  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'agent_permissions')
     and exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'permissions') then
    update public.agents a
    set permissions = coalesce((
      select array_agg(p.permission_key order by p.permission_key)
      from public.agent_permissions ap
      join public.permissions p on p.id = ap.permission_id
      where ap.agent_id = a.id
    ), '{}');
  end if;
end $$;

alter table public.agents drop column if exists workflow_id cascade;

-- 2. Drop Stage 2 views & RPCs
drop view if exists public.approved_content_for_preparation cascade;
drop view if exists public.content_preparation_overview cascade;
drop view if exists public.batch_preparation_summary cascade;
drop view if exists public.website_ready_content cascade;
drop view if exists public.facebook_ready_content cascade;
drop view if exists public.instagram_ready_content cascade;
drop view if exists public.email_ready_content cascade;

drop function if exists public.start_content_preparation cascade;
drop function if exists public.update_preparation_draft cascade;
drop function if exists public.reopen_content_preparation cascade;
drop function if exists public.set_channel_readiness cascade;
drop function if exists public.claim_publication_job cascade;
drop function if exists public.claim_media_upload_jobs cascade;
drop function if exists public.complete_media_upload_job cascade;

-- 3. Drop all legacy W01, W04B, Stage 2, RBAC, and audit tables
drop table if exists public.publication_attempts cascade;
drop table if exists public.publication_jobs cascade;
drop table if exists public.publication_destinations cascade;
drop table if exists public.external_content_mappings cascade;
drop table if exists public.content_reviews cascade;
drop table if exists public.content_revisions cascade;
drop table if exists public.content_sources cascade;
drop table if exists public.content_items cascade;
drop table if exists public.event_revisions cascade;
drop table if exists public.business_revisions cascade;
drop table if exists public.offer_revisions cascade;
drop table if exists public.canonical_assets cascade;
drop table if exists public.media_upload_jobs cascade;
drop table if exists public.media_assets cascade;
drop table if exists public.workflow_approval_policies cascade;
drop table if exists public.workflows cascade;
drop table if exists public.role_permissions cascade;
drop table if exists public.agent_permissions cascade;
drop table if exists public.permissions cascade;
drop table if exists public.roles cascade;
drop table if exists public.agent_runs cascade;
drop table if exists public.audit_logs cascade;
drop table if exists public.idempotency_keys cascade;
drop table if exists public.notifications cascade;
drop table if exists public.event_types cascade;
drop table if exists public.event_categories cascade;
drop table if exists public.business_categories cascade;
drop table if exists public.offer_types cascade;

-- 4. Unify status column across events, businesses, offers, magazines:
--    ('pending', 'preparing', 'approved', 'rejected')
do $$
declare
  tbl text;
  c record;
begin
  foreach tbl in array array['events', 'businesses', 'offers', 'magazines'] loop
    -- Drop existing status / Stage 2 check constraints
    for c in
      select conname
      from pg_constraint
      where conrelid = format('public.%I', tbl)::regclass
        and contype = 'c'
        and (conname like '%status%' or conname like '%channel%' or conname like '%prep%')
    loop
      execute format('alter table public.%I drop constraint if exists %I', tbl, c.conname);
    end loop;

    -- Map old statuses into ('pending', 'preparing', 'approved', 'rejected')
    execute format($q$
      update public.%I
      set status = case
        when status in ('approved', 'ready_to_publish') or is_published = true then 'approved'
        when status = 'preparing' then 'preparing'
        when status = 'rejected' then 'rejected'
        else 'pending'
      end
    $q$, tbl);

    execute format('alter table public.%I alter column status set default ''pending''', tbl);
    execute format(
      'alter table public.%I add constraint %I check (status in (''pending'', ''preparing'', ''approved'', ''rejected''))',
      tbl,
      'chk_' || tbl || '_status'
    );
  end loop;
end $$;
