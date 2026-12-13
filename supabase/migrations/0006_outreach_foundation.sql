-- Unified Outreach repository. Additive migration: no existing content is changed.
create extension if not exists pgcrypto;

create or replace function public.outreach_email_key(value text)
returns text language sql immutable parallel safe as $$
  select nullif(lower(btrim(value)), '')
$$;

create or replace function public.outreach_operator_role()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select r.name from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.auth_user_id = (select auth.uid()) and p.status = 'active'
  limit 1
$$;
revoke all on function public.outreach_operator_role() from public;
grant execute on function public.outreach_operator_role() to authenticated, service_role;

create or replace function public.outreach_can_read()
returns boolean language sql stable as $$
  select public.outreach_operator_role() in ('viewer','reviewer','operations_manager','super_admin')
$$;
create or replace function public.outreach_can_write()
returns boolean language sql stable as $$
  select public.outreach_operator_role() in ('operations_manager','super_admin')
$$;
create or replace function public.outreach_can_admin()
returns boolean language sql stable as $$
  select public.outreach_operator_role() = 'super_admin'
$$;
revoke all on function public.outreach_can_read() from public;
revoke all on function public.outreach_can_write() from public;
revoke all on function public.outreach_can_admin() from public;
grant execute on function public.outreach_can_read() to authenticated, service_role;
grant execute on function public.outreach_can_write() to authenticated, service_role;
grant execute on function public.outreach_can_admin() to authenticated, service_role;

create table if not exists public.outreach_leads (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (length(btrim(business_name)) > 0),
  contact_name text, contact_role text, email text, phone text, website_url text,
  category text, subcategory text, business_description text, address text,
  suburb text, city text, state text, postcode text, country text,
  source text, source_url text, source_reference text,
  source_metadata jsonb not null default '{}'::jsonb,
  lead_status text not null default 'new' check (lead_status in ('new','researching','qualified','contacted','interested','not_interested','converted','invalid','archived')),
  notes text, last_contacted_at timestamptz,
  converted_business_id uuid references public.businesses(id) on delete set null,
  converted_contact_id uuid,
  converted_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
  constraint outreach_leads_email_format check (email is null or email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
create index if not exists outreach_leads_status_idx on public.outreach_leads(lead_status, created_at desc);
create index if not exists outreach_leads_email_idx on public.outreach_leads(public.outreach_email_key(email));
create index if not exists outreach_leads_business_name_idx on public.outreach_leads(lower(business_name));
create index if not exists outreach_leads_suburb_idx on public.outreach_leads(suburb);
create index if not exists outreach_leads_converted_business_idx on public.outreach_leads(converted_business_id);

create table if not exists public.outreach_contacts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete set null,
  full_name text, display_name text not null check (length(btrim(display_name)) > 0),
  job_title text, email text not null, phone text,
  contact_type text not null default 'person' check (contact_type in ('person','organization')),
  contact_status text not null default 'active' check (contact_status in ('active','inactive','archived')),
  relationship_type text,
  newsletter_subscription_status text not null default 'unknown' check (newsletter_subscription_status in ('unknown','subscribed','unsubscribed')),
  newsletter_subscribed_at timestamptz, newsletter_unsubscribed_at timestamptz,
  subscription_source text, preferred_contact_channel text, notes text,
  source_lead_id uuid references public.outreach_leads(id) on delete set null,
  last_contacted_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
  constraint outreach_contacts_email_format check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
alter table public.outreach_leads add constraint outreach_leads_converted_contact_fk
  foreign key (converted_contact_id) references public.outreach_contacts(id) on delete set null;
create unique index if not exists outreach_contacts_business_email_uq
  on public.outreach_contacts(business_id, public.outreach_email_key(email))
  where business_id is not null and archived_at is null;
create index if not exists outreach_contacts_email_idx on public.outreach_contacts(public.outreach_email_key(email));
create index if not exists outreach_contacts_status_idx on public.outreach_contacts(contact_status, created_at desc);
create index if not exists outreach_contacts_business_idx on public.outreach_contacts(business_id);
create index if not exists outreach_contacts_subscription_idx on public.outreach_contacts(newsletter_subscription_status);

create table if not exists public.outreach_segments (
  id uuid primary key default gen_random_uuid(),
  segment_name text not null check (length(btrim(segment_name)) > 0),
  segment_description text, segment_status text not null default 'active' check (segment_status in ('active','archived')),
  segment_color text, created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz
);
create unique index if not exists outreach_segments_name_uq on public.outreach_segments(lower(btrim(segment_name))) where archived_at is null;

create table if not exists public.outreach_lead_segments (
  lead_id uuid not null references public.outreach_leads(id) on delete cascade,
  segment_id uuid not null references public.outreach_segments(id) on delete restrict,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), primary key (lead_id, segment_id)
);
create index if not exists outreach_lead_segments_segment_idx on public.outreach_lead_segments(segment_id, lead_id);
create table if not exists public.outreach_contact_segments (
  contact_id uuid not null references public.outreach_contacts(id) on delete cascade,
  segment_id uuid not null references public.outreach_segments(id) on delete restrict,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), primary key (contact_id, segment_id)
);
create index if not exists outreach_contact_segments_segment_idx on public.outreach_contact_segments(segment_id, contact_id);

create table if not exists public.outreach_email_templates (
  id uuid primary key default gen_random_uuid(),
  template_name text not null check (length(btrim(template_name)) > 0),
  template_description text, template_category text,
  email_subject text, html_content text, plain_text_content text, preview_text text,
  email_template_status text not null default 'draft' check (email_template_status in ('draft','ready','archived')),
  template_version integer not null default 1 check (template_version > 0),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
  constraint outreach_template_ready_content check (email_template_status <> 'ready' or (length(btrim(coalesce(email_subject,''))) > 0 and length(btrim(coalesce(html_content,''))) > 0))
);
create index if not exists outreach_templates_status_idx on public.outreach_email_templates(email_template_status, updated_at desc);

create table if not exists public.outreach_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_name text not null check (length(btrim(campaign_name)) > 0),
  campaign_description text, campaign_objective text, campaign_instructions text,
  campaign_type text not null default 'general' check (campaign_type in ('lead_outreach','business_engagement','newsletter','event_promotion','offer_collection','partnership','general')),
  email_template_id uuid references public.outreach_email_templates(id) on delete restrict,
  email_template_version integer, email_subject_snapshot text, email_html_snapshot text, email_plain_text_snapshot text,
  start_date date, end_date date, campaign_timezone text not null default 'Australia/Sydney',
  email_campaign_status text not null default 'draft' check (email_campaign_status in ('draft','ready','in_progress','paused','completed','cancelled','archived')),
  ready_at timestamptz, ready_by uuid references public.profiles(id) on delete set null,
  execution_started_at timestamptz, completed_at timestamptz, execution_notes text,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
  constraint outreach_campaign_dates check (end_date is null or start_date is null or end_date >= start_date)
);
create index if not exists outreach_campaigns_status_idx on public.outreach_campaigns(email_campaign_status, start_date);
create index if not exists outreach_campaigns_template_idx on public.outreach_campaigns(email_template_id);

create table if not exists public.outreach_campaign_segments (
  campaign_id uuid not null references public.outreach_campaigns(id) on delete cascade,
  segment_id uuid not null references public.outreach_segments(id) on delete restrict,
  created_at timestamptz not null default now(), primary key (campaign_id, segment_id)
);
create index if not exists outreach_campaign_segments_segment_idx on public.outreach_campaign_segments(segment_id, campaign_id);

create or replace function public.outreach_guard_campaign_change()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare target_campaign uuid;
begin
  if tg_table_name='outreach_campaign_segments' then
    if tg_op='DELETE' then target_campaign:=old.campaign_id; else target_campaign:=new.campaign_id; end if;
    if exists (select 1 from public.outreach_campaigns where id=target_campaign and email_campaign_status<>'draft') then
      raise exception 'Return campaign to draft before changing its segments';
    end if;
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  if old.email_campaign_status<>'draft' and
     (new.campaign_name,new.campaign_description,new.campaign_objective,new.campaign_instructions,new.campaign_type,new.email_template_id,new.start_date,new.end_date)
     is distinct from
     (old.campaign_name,old.campaign_description,old.campaign_objective,old.campaign_instructions,old.campaign_type,old.email_template_id,old.start_date,old.end_date) then
    raise exception 'Return campaign to draft before editing content';
  end if;
  return new;
end $$;
create trigger outreach_campaign_guard before update on public.outreach_campaigns
  for each row execute function public.outreach_guard_campaign_change();
create trigger outreach_campaign_segments_guard before insert or update or delete on public.outreach_campaign_segments
  for each row execute function public.outreach_guard_campaign_change();

create table if not exists public.outreach_suppressions (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  suppression_scope text not null check (suppression_scope in ('all_email','newsletter','marketing_outreach')),
  suppression_reason text not null check (suppression_reason in ('unsubscribed','manual_exclusion','invalid_email','hard_bounce','complaint','other')),
  suppression_source text, suppressed_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  notes text, revoked_at timestamptz
);
create unique index if not exists outreach_suppressions_active_uq
  on public.outreach_suppressions(public.outreach_email_key(email), suppression_scope) where revoked_at is null;
create index if not exists outreach_suppressions_email_idx on public.outreach_suppressions(public.outreach_email_key(email));

-- Reuse the existing timestamp trigger function; no existing table is modified.
create trigger outreach_leads_updated before update on public.outreach_leads for each row execute function public.set_updated_at();
create trigger outreach_contacts_updated before update on public.outreach_contacts for each row execute function public.set_updated_at();
create trigger outreach_segments_updated before update on public.outreach_segments for each row execute function public.set_updated_at();
create trigger outreach_templates_updated before update on public.outreach_email_templates for each row execute function public.set_updated_at();
create trigger outreach_campaigns_updated before update on public.outreach_campaigns for each row execute function public.set_updated_at();

-- The API grants are intentionally limited to authenticated users with an active profile.
do $$ declare tbl text; begin
  foreach tbl in array array['outreach_leads','outreach_contacts','outreach_segments','outreach_lead_segments','outreach_contact_segments','outreach_email_templates','outreach_campaigns','outreach_campaign_segments','outreach_suppressions'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from anon', tbl);
    execute format('grant select, insert, update on public.%I to authenticated', tbl);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.outreach_can_read()))', tbl || '_read', tbl);
    if tbl = 'outreach_suppressions' then
      execute format('create policy %I on public.%I for insert to authenticated with check ((select public.outreach_can_admin()))', tbl || '_insert', tbl);
      execute format('create policy %I on public.%I for update to authenticated using ((select public.outreach_can_admin())) with check ((select public.outreach_can_admin()))', tbl || '_update', tbl);
    else
      execute format('create policy %I on public.%I for insert to authenticated with check ((select public.outreach_can_write()))', tbl || '_insert', tbl);
      execute format('create policy %I on public.%I for update to authenticated using ((select public.outreach_can_write())) with check ((select public.outreach_can_write()))', tbl || '_update', tbl);
    end if;
    if tbl in ('outreach_lead_segments','outreach_contact_segments','outreach_campaign_segments') then
      execute format('grant delete on public.%I to authenticated', tbl);
      execute format('create policy %I on public.%I for delete to authenticated using ((select public.outreach_can_write()))', tbl || '_delete', tbl);
    end if;
  end loop;
end $$;

-- Deletion is restricted to no outreach tables. Applications archive records instead.

create or replace view public.v_outreach_segment_summary with (security_invoker = true) as
select s.id, s.segment_name, s.segment_status,
       (select count(*) from public.outreach_lead_segments ls where ls.segment_id=s.id) as lead_count,
       (select count(*) from public.outreach_contact_segments cs where cs.segment_id=s.id) as contact_count
from public.outreach_segments s;
grant select on public.v_outreach_segment_summary to authenticated;

-- Each normalized address appears once. Contacts win ties over leads.
create or replace function public.outreach_campaign_audience(p_campaign_id uuid)
returns table(recipient_id uuid, recipient_type text, business_id uuid, business_name text,
              contact_name text, email text, normalized_email text, exclusion_reason text)
language sql stable security invoker set search_path = public, pg_temp as $$
with campaign as (select id, campaign_type from public.outreach_campaigns where id=p_campaign_id),
members as (
  select l.id recipient_id, 'lead'::text recipient_type, l.converted_business_id business_id,
         l.business_name, l.contact_name, l.email, public.outreach_email_key(l.email) normalized_email,
         l.lead_status as record_status, 'unknown'::text subscription_status, 2 priority
  from public.outreach_leads l join public.outreach_lead_segments ls on ls.lead_id=l.id
  join public.outreach_campaign_segments cs on cs.segment_id=ls.segment_id and cs.campaign_id=p_campaign_id
  union all
  select c.id, 'contact', c.business_id, coalesce(b.business_name,c.display_name), c.display_name,
         c.email, public.outreach_email_key(c.email), c.contact_status, c.newsletter_subscription_status, 1
  from public.outreach_contacts c join public.outreach_contact_segments ms on ms.contact_id=c.id
  join public.outreach_campaign_segments cs on cs.segment_id=ms.segment_id and cs.campaign_id=p_campaign_id
  left join public.businesses b on b.id=c.business_id
), evaluated as (
 select m.*,
   case when m.normalized_email is null then 'missing_email'
        when m.email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then 'invalid_email'
        when m.record_status in ('archived','invalid','converted','inactive','not_interested') then 'inactive'
        when exists (select 1 from public.outreach_suppressions x where x.revoked_at is null
          and public.outreach_email_key(x.email)=m.normalized_email
          and (x.suppression_scope='all_email' or (x.suppression_scope='newsletter' and (select campaign_type from campaign)='newsletter')
            or (x.suppression_scope='marketing_outreach' and (select campaign_type from campaign)<>'newsletter'))) then 'suppressed'
        when (select campaign_type from campaign)='newsletter' and m.subscription_status<>'subscribed' then 'not_subscribed'
        else null end reason
 from members m
), ranked as (
 select e.*, row_number() over (partition by coalesce(e.normalized_email, e.recipient_id::text) order by (e.reason is not null), e.priority, e.recipient_id) as rank
 from evaluated e
)
select recipient_id, recipient_type, business_id, business_name, contact_name, email, normalized_email,
       case when rank>1 then 'duplicate' else reason end as exclusion_reason
from ranked;
$$;
revoke all on function public.outreach_campaign_audience(uuid) from public;
grant execute on function public.outreach_campaign_audience(uuid) to authenticated, service_role;

create or replace function public.outreach_mark_campaign_ready(p_campaign_id uuid)
returns public.outreach_campaigns language plpgsql security invoker set search_path = public, pg_temp as $$
declare c public.outreach_campaigns; t public.outreach_email_templates; n bigint;
begin
  if not public.outreach_can_write() then raise exception 'Insufficient permission'; end if;
  select * into c from public.outreach_campaigns where id=p_campaign_id for update;
  if not found then raise exception 'Campaign not found'; end if;
  if c.email_campaign_status <> 'draft' then raise exception 'Campaign must be draft'; end if;
  if coalesce(btrim(c.campaign_description),'')='' or coalesce(btrim(c.campaign_instructions),'')='' then raise exception 'Description and instructions required'; end if;
  if c.start_date is null or c.end_date is null then raise exception 'Campaign dates required'; end if;
  if c.email_template_id is null then raise exception 'Template required'; end if;
  select * into t from public.outreach_email_templates where id=c.email_template_id and email_template_status='ready';
  if not found then raise exception 'Ready template required'; end if;
  if not exists (select 1 from public.outreach_campaign_segments cs join public.outreach_segments s on s.id=cs.segment_id where cs.campaign_id=p_campaign_id and s.segment_status='active') then raise exception 'Active segment required'; end if;
  select count(*) into n from public.outreach_campaign_audience(p_campaign_id) where exclusion_reason is null;
  if n=0 then raise exception 'Eligible audience required'; end if;
  update public.outreach_campaigns set email_campaign_status='ready', email_template_version=t.template_version,
    email_subject_snapshot=t.email_subject, email_html_snapshot=t.html_content,
    email_plain_text_snapshot=t.plain_text_content, ready_at=now(), ready_by=(select p.id from public.profiles p where p.auth_user_id=auth.uid() limit 1)
  where id=p_campaign_id returning * into c;
  return c;
end $$;
revoke all on function public.outreach_mark_campaign_ready(uuid) from public;
grant execute on function public.outreach_mark_campaign_ready(uuid) to authenticated;

-- Replace a record's segment set atomically. The table name is selected from a fixed list.
create or replace function public.outreach_set_segments(p_kind text, p_owner_id uuid, p_segment_ids uuid[])
returns integer language plpgsql security invoker set search_path = public, pg_temp as $$
declare table_name text; owner_column text; updated_count integer;
begin
  if not public.outreach_can_write() then raise exception 'Insufficient permission'; end if;
  if p_kind='lead' then table_name:='outreach_lead_segments'; owner_column:='lead_id';
  elsif p_kind='contact' then table_name:='outreach_contact_segments'; owner_column:='contact_id';
  elsif p_kind='campaign' then table_name:='outreach_campaign_segments'; owner_column:='campaign_id';
    if not exists (select 1 from public.outreach_campaigns where id=p_owner_id and email_campaign_status='draft') then
      raise exception 'Only draft campaigns can change segments';
    end if;
  else raise exception 'Invalid membership kind'; end if;
  if exists (select 1 from unnest(p_segment_ids) sid left join public.outreach_segments s on s.id=sid
             where s.id is null or s.segment_status<>'active') then raise exception 'Segment is missing or archived'; end if;
  execute format('delete from public.%I where %I=$1',table_name,owner_column) using p_owner_id;
  execute format('insert into public.%I (%I,segment_id) select $1, unnest($2) on conflict do nothing',table_name,owner_column)
    using p_owner_id, p_segment_ids;
  get diagnostics updated_count = row_count;
  return updated_count;
end $$;
revoke all on function public.outreach_set_segments(text,uuid,uuid[]) from public;
grant execute on function public.outreach_set_segments(text,uuid,uuid[]) to authenticated;
