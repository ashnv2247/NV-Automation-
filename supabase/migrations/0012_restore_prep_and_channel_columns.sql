-- ============================================================================
-- Migration 0012: Restore Preparation & Channel Columns Across All 4 Tables
-- Adds batch_*, preparation_*, prepared_*, committed_*, and channel status
-- columns to events, businesses, offers, and magazines.
-- ============================================================================

do $$
declare
  tbl text;
begin
  foreach tbl in array array['events', 'businesses', 'offers', 'magazines'] loop
    execute format('alter table public.%I add column if not exists batch_id uuid', tbl);
    execute format('alter table public.%I add column if not exists batch_name text', tbl);
    execute format('alter table public.%I add column if not exists preparation_status text not null default ''pending''', tbl);
    execute format('alter table public.%I add column if not exists preparation_draft jsonb', tbl);
    execute format('alter table public.%I add column if not exists original_snapshot jsonb', tbl);
    execute format('alter table public.%I add column if not exists preparation_version integer not null default 0', tbl);
    execute format('alter table public.%I add column if not exists preparation_notes text', tbl);
    execute format('alter table public.%I add column if not exists prepared_at timestamptz', tbl);
    execute format('alter table public.%I add column if not exists prepared_by text', tbl);
    execute format('alter table public.%I add column if not exists committed_at timestamptz', tbl);
    execute format('alter table public.%I add column if not exists committed_by text', tbl);
    execute format('alter table public.%I add column if not exists website_status text not null default ''pending''', tbl);
    execute format('alter table public.%I add column if not exists facebook_status text not null default ''not_selected''', tbl);
    execute format('alter table public.%I add column if not exists instagram_status text not null default ''not_selected''', tbl);
    execute format('alter table public.%I add column if not exists email_status text not null default ''not_selected''', tbl);
  end loop;
end $$;
