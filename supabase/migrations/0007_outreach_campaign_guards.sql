-- Enforce campaign state transitions for direct database clients as well as the UI.
create or replace function public.outreach_guard_campaign_status()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare allowed text[];
begin
  if new.email_campaign_status = old.email_campaign_status then return new; end if;
  allowed := case old.email_campaign_status
    when 'draft' then array['ready','cancelled','archived']
    when 'ready' then array['draft','in_progress','cancelled']
    when 'in_progress' then array['paused','completed','cancelled']
    when 'paused' then array['in_progress','completed','cancelled']
    when 'completed' then array['archived']
    when 'cancelled' then array['archived']
    else array[]::text[] end;
  if not new.email_campaign_status = any(allowed) then raise exception 'Invalid campaign status transition'; end if;
  if new.email_campaign_status='ready' then
    if new.campaign_type='newsletter' then raise exception 'Newsletter readiness is blocked until website subscription sync is verified'; end if;
    if coalesce(btrim(new.campaign_description),'')='' or coalesce(btrim(new.campaign_instructions),'')='' or
       new.start_date is null or new.end_date is null or
       coalesce(btrim(new.email_subject_snapshot),'')='' or coalesce(btrim(new.email_html_snapshot),'')='' then
      raise exception 'Campaign content, dates, and snapshots are required before readiness';
    end if;
    if not exists (select 1 from public.outreach_campaign_segments cs join public.outreach_segments s on s.id=cs.segment_id where cs.campaign_id=new.id and s.segment_status='active') then
      raise exception 'An active segment is required before readiness';
    end if;
    if not exists (select 1 from public.outreach_campaign_audience(new.id) a where a.exclusion_reason is null) then
      raise exception 'An eligible recipient is required before readiness';
    end if;
  end if;
  if new.email_campaign_status='draft' then
    new.ready_at:=null; new.ready_by:=null; new.email_template_version:=null;
    new.email_subject_snapshot:=null; new.email_html_snapshot:=null; new.email_plain_text_snapshot:=null;
  end if;
  if new.email_campaign_status='in_progress' and new.execution_started_at is null then new.execution_started_at:=now(); end if;
  if new.email_campaign_status='completed' then new.completed_at:=now(); end if;
  return new;
end $$;
create trigger outreach_campaign_status_guard before update on public.outreach_campaigns
  for each row execute function public.outreach_guard_campaign_status();
