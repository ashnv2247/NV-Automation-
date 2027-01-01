-- ============================================================================
-- Migration 0015: Division B — Minimal Transactional RPCs
-- Enforces:
--   - Human-only approvals derived strictly from auth.uid() -> public.profiles
--   - Stale-version rejection (optimistic concurrency)
--   - Atomic FOR UPDATE SKIP LOCKED claim/lease locking with bounded retries
--   - Allowlisted Division A source validation (zero dynamic SQL)
--   - Immutable previous_snapshot logging in social_media.activity_logs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Auth & Eligibility Helpers (internal)
-- ----------------------------------------------------------------------------
create or replace function social_media.current_operator_role()
returns text
language sql
stable
security definer
set search_path = social_media, public, pg_temp
as $$
  select p.role
  from public.profiles p
  where p.auth_user_id = (select auth.uid())
    and p.status = 'active'
  limit 1;
$$;

create or replace function social_media.current_operator_profile_id()
returns uuid
language sql
stable
security definer
set search_path = social_media, public, pg_temp
as $$
  select p.id
  from public.profiles p
  where p.auth_user_id = (select auth.uid())
    and p.status = 'active'
  limit 1;
$$;

create or replace function social_media.is_active_operator()
returns boolean
language sql
stable
set search_path = social_media, public, pg_temp
as $$
  select social_media.current_operator_role() in ('viewer', 'reviewer', 'operations_manager', 'super_admin');
$$;

create or replace function social_media.can_manage_campaigns()
returns boolean
language sql
stable
set search_path = social_media, public, pg_temp
as $$
  select social_media.current_operator_role() in ('operations_manager', 'super_admin');
$$;

create or replace function social_media.can_review_content()
returns boolean
language sql
stable
set search_path = social_media, public, pg_temp
as $$
  select social_media.current_operator_role() in ('reviewer', 'operations_manager', 'super_admin');
$$;

-- Allowlisted validator for Division A source references (zero dynamic SQL)
create or replace function social_media.validate_source_references(p_refs jsonb)
returns void
language plpgsql
stable
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_ref jsonb;
  v_type text;
  v_id_text text;
  v_id uuid;
  v_exists boolean;
begin
  if p_refs is null or jsonb_typeof(p_refs) <> 'array' then
    raise exception 'source_references must be a JSON array';
  end if;

  for v_ref in select * from jsonb_array_elements(p_refs) loop
    v_type := lower(coalesce(v_ref->>'source_type', ''));
    v_id_text := coalesce(v_ref->>'source_id', '');

    if v_type not in ('event', 'business', 'offer', 'magazine') then
      raise exception 'Unsupported source_type: %', v_type;
    end if;

    begin
      v_id := v_id_text::uuid;
    exception when others then
      raise exception 'Invalid source_id UUID: %', v_id_text;
    end;

    if v_type = 'event' then
      select exists (
        select 1 from public.events
        where id = v_id and status = 'approved' and is_published = true
      ) into v_exists;
    elsif v_type = 'business' then
      select exists (
        select 1 from public.businesses
        where id = v_id and status = 'approved' and is_published = true
      ) into v_exists;
    elsif v_type = 'offer' then
      select exists (
        select 1 from public.offers
        where id = v_id and status = 'approved' and is_published = true
      ) into v_exists;
    elsif v_type = 'magazine' then
      select exists (
        select 1 from public.magazines
        where id = v_id and status = 'approved' and is_published = true
      ) into v_exists;
    end if;

    if not coalesce(v_exists, false) then
      raise exception 'Referenced % record % is missing or not eligible (must be status=approved and is_published=true)', v_type, v_id;
    end if;
  end loop;
end;
$$;

-- Helper to resolve employee_id from job_code
create or replace function social_media.employee_id_for_job(p_job_code text)
returns uuid
language sql
stable
set search_path = social_media, pg_temp
as $$
  select id from social_media.employees
  where p_job_code = any(assigned_jobs)
  limit 1;
$$;

-- ----------------------------------------------------------------------------
-- HUMAN-ONLY RPC 1: review_campaign_plan
-- ----------------------------------------------------------------------------
create or replace function social_media.review_campaign_plan(
  p_run_id uuid,
  p_expected_plan_version integer,
  p_decision text,
  p_feedback text default null,
  p_idempotency_key text default null
)
returns social_media.campaign_runs
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_profile_id uuid;
  v_role text;
  v_run social_media.campaign_runs;
  v_existing_log uuid;
  v_next_status text;
  v_action text;
begin
  v_profile_id := social_media.current_operator_profile_id();
  v_role := social_media.current_operator_role();

  if v_profile_id is null or v_role not in ('reviewer', 'operations_manager', 'super_admin') then
    raise exception 'UNAUTHORIZED: Human reviewer session required' using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'changes_requested') then
    raise exception 'Invalid decision: %', p_decision using errcode = '22023';
  end if;

  if p_decision = 'changes_requested' and length(btrim(coalesce(p_feedback, ''))) = 0 then
    raise exception 'Feedback is required when requesting plan changes' using errcode = '22023';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_log
    from social_media.activity_logs
    where idempotency_key = p_idempotency_key
    limit 1;
    if v_existing_log is not null then
      select * into v_run from social_media.campaign_runs where id = p_run_id;
      return v_run;
    end if;
  end if;

  select * into v_run
  from social_media.campaign_runs
  where id = p_run_id
  for update;

  if not found then
    raise exception 'Campaign run not found' using errcode = 'P0002';
  end if;

  if v_run.status not in ('pending_plan_review', 'insufficient_content') then
    raise exception 'Campaign run in status % cannot be plan-reviewed', v_run.status using errcode = '40900';
  end if;

  if v_run.plan_version <> p_expected_plan_version or v_run.plan_version = 0 then
    raise exception 'STALE_VERSION: Expected plan v%, current is v%', p_expected_plan_version, v_run.plan_version
      using errcode = '40001';
  end if;

  if p_decision = 'approved' and v_run.status = 'insufficient_content' then
    raise exception 'Cannot approve a plan flagged as insufficient_content; request a revised plan or cancel'
      using errcode = '40900';
  end if;

  if p_decision = 'approved' then
    v_next_status := 'creating_content';
    v_action := 'plan_approved';
  else
    v_next_status := 'plan_needs_revision';
    v_action := 'plan_revision_requested';
  end if;

  update social_media.campaign_runs
  set status = v_next_status,
      review_feedback = case when p_decision = 'changes_requested' then btrim(p_feedback) else nullif(btrim(coalesce(p_feedback, '')), '') end,
      reviewed_by = v_profile_id,
      reviewed_at = now(),
      approved_plan_version = case when p_decision = 'approved' then v_run.plan_version else null end,
      claimed_by = null,
      claim_token = null,
      lease_expires_at = null,
      next_retry_at = null,
      error_message = null
  where id = p_run_id
  returning * into v_run;

  insert into social_media.activity_logs (
    campaign_run_id, actor_type, actor_id, action,
    entity_type, entity_id, entity_version, idempotency_key, status, details
  ) values (
    v_run.id, 'human', v_profile_id::text, v_action,
    'campaign_run', v_run.id, v_run.plan_version, p_idempotency_key, 'succeeded',
    jsonb_build_object(
      'decision', p_decision,
      'plan_version', v_run.plan_version,
      'feedback', nullif(btrim(coalesce(p_feedback, '')), ''),
      'next_status', v_next_status
    )
  );

  return v_run;
end;
$$;

-- ----------------------------------------------------------------------------
-- HUMAN-ONLY RPC 2: review_post
-- ----------------------------------------------------------------------------
create or replace function social_media.review_post(
  p_post_id uuid,
  p_expected_version integer,
  p_decision text,
  p_feedback text default null,
  p_idempotency_key text default null
)
returns social_media.posts
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_profile_id uuid;
  v_role text;
  v_post social_media.posts;
  v_existing_log uuid;
  v_remaining integer;
begin
  v_profile_id := social_media.current_operator_profile_id();
  v_role := social_media.current_operator_role();

  if v_profile_id is null or v_role not in ('reviewer', 'operations_manager', 'super_admin') then
    raise exception 'UNAUTHORIZED: Human reviewer session required' using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'changes_requested') then
    raise exception 'Invalid decision: %', p_decision using errcode = '22023';
  end if;

  if p_decision = 'changes_requested' and length(btrim(coalesce(p_feedback, ''))) = 0 then
    raise exception 'Feedback is required when requesting post revisions' using errcode = '22023';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_log
    from social_media.activity_logs
    where idempotency_key = p_idempotency_key
    limit 1;
    if v_existing_log is not null then
      select * into v_post from social_media.posts where id = p_post_id;
      return v_post;
    end if;
  end if;

  select * into v_post
  from social_media.posts
  where id = p_post_id
  for update;

  if not found then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  if v_post.status = 'published' or v_post.status = 'cancelled' then
    raise exception 'Post in status % cannot be reviewed', v_post.status using errcode = '40900';
  end if;

  if p_decision = 'approved' and v_post.status <> 'pending_review' then
    raise exception 'Only pending_review posts can be approved (current: %)', v_post.status using errcode = '40900';
  end if;

  if v_post.version <> p_expected_version or v_post.version = 0 then
    raise exception 'STALE_VERSION: Expected post v%, current is v%', p_expected_version, v_post.version
      using errcode = '40001';
  end if;

  update social_media.posts
  set status = case when p_decision = 'approved' then 'approved' else 'needs_revision' end,
      approved_version = case when p_decision = 'approved' then v_post.version else null end,
      review_feedback = case when p_decision = 'changes_requested' then btrim(p_feedback) else nullif(btrim(coalesce(p_feedback, '')), '') end,
      reviewed_by = v_profile_id,
      reviewed_at = now(),
      claimed_by = null,
      claim_token = null,
      lease_expires_at = null,
      next_retry_at = null,
      error_message = null
  where id = p_post_id
  returning * into v_post;

  insert into social_media.activity_logs (
    campaign_run_id, actor_type, actor_id, action,
    entity_type, entity_id, entity_version, idempotency_key, status, details
  ) values (
    v_post.campaign_run_id, 'human', v_profile_id::text,
    case when p_decision = 'approved' then 'content_approved' else 'content_revision_requested' end,
    'post', v_post.id, v_post.version, p_idempotency_key, 'succeeded',
    jsonb_build_object(
      'decision', p_decision,
      'version', v_post.version,
      'feedback', nullif(btrim(coalesce(p_feedback, '')), '')
    )
  );

  -- Advance parent run to completed only when all active posts are approved/published
  if p_decision = 'approved' then
    select count(*) into v_remaining
    from social_media.posts
    where campaign_run_id = v_post.campaign_run_id
      and status not in ('approved', 'published', 'cancelled');

    if v_remaining = 0 then
      update social_media.campaign_runs
      set status = 'completed',
          completed_at = coalesce(completed_at, now())
      where id = v_post.campaign_run_id
        and status in ('creating_content', 'pending_content_review');
    end if;
  elsif p_decision = 'changes_requested' then
    update social_media.campaign_runs
    set status = 'pending_content_review',
        completed_at = null
    where id = v_post.campaign_run_id
      and status = 'completed';
  end if;

  return v_post;
end;
$$;

-- ----------------------------------------------------------------------------
-- HUMAN-ONLY RPC 3: review_newsletter
-- ----------------------------------------------------------------------------
create or replace function social_media.review_newsletter(
  p_newsletter_id uuid,
  p_expected_version integer,
  p_decision text,
  p_feedback text default null,
  p_idempotency_key text default null
)
returns social_media.newsletters
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_profile_id uuid;
  v_role text;
  v_nl social_media.newsletters;
  v_existing_log uuid;
  v_remaining integer;
begin
  v_profile_id := social_media.current_operator_profile_id();
  v_role := social_media.current_operator_role();

  if v_profile_id is null or v_role not in ('reviewer', 'operations_manager', 'super_admin') then
    raise exception 'UNAUTHORIZED: Human reviewer session required' using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'changes_requested') then
    raise exception 'Invalid decision: %', p_decision using errcode = '22023';
  end if;

  if p_decision = 'changes_requested' and length(btrim(coalesce(p_feedback, ''))) = 0 then
    raise exception 'Feedback is required when requesting newsletter revisions' using errcode = '22023';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_log
    from social_media.activity_logs
    where idempotency_key = p_idempotency_key
    limit 1;
    if v_existing_log is not null then
      select * into v_nl from social_media.newsletters where id = p_newsletter_id;
      return v_nl;
    end if;
  end if;

  select * into v_nl
  from social_media.newsletters
  where id = p_newsletter_id
  for update;

  if not found then
    raise exception 'Newsletter not found' using errcode = 'P0002';
  end if;

  if v_nl.status = 'published' or v_nl.status = 'cancelled' then
    raise exception 'Newsletter in status % cannot be reviewed', v_nl.status using errcode = '40900';
  end if;

  if p_decision = 'approved' and v_nl.status <> 'pending_review' then
    raise exception 'Only pending_review newsletters can be approved (current: %)', v_nl.status using errcode = '40900';
  end if;

  if v_nl.version <> p_expected_version or v_nl.version = 0 then
    raise exception 'STALE_VERSION: Expected newsletter v%, current is v%', p_expected_version, v_nl.version
      using errcode = '40001';
  end if;

  update social_media.newsletters
  set status = case when p_decision = 'approved' then 'approved' else 'needs_revision' end,
      approved_version = case when p_decision = 'approved' then v_nl.version else null end,
      review_feedback = case when p_decision = 'changes_requested' then btrim(p_feedback) else nullif(btrim(coalesce(p_feedback, '')), '') end,
      reviewed_by = v_profile_id,
      reviewed_at = now(),
      claimed_by = null,
      claim_token = null,
      lease_expires_at = null,
      next_retry_at = null,
      error_message = null
  where id = p_newsletter_id
  returning * into v_nl;

  insert into social_media.activity_logs (
    campaign_run_id, actor_type, actor_id, action,
    entity_type, entity_id, entity_version, idempotency_key, status, details
  ) values (
    v_nl.campaign_run_id, 'human', v_profile_id::text,
    case when p_decision = 'approved' then 'content_approved' else 'content_revision_requested' end,
    'newsletter', v_nl.id, v_nl.version, p_idempotency_key, 'succeeded',
    jsonb_build_object(
      'decision', p_decision,
      'version', v_nl.version,
      'feedback', nullif(btrim(coalesce(p_feedback, '')), '')
    )
  );

  if p_decision = 'approved' then
    select count(*) into v_remaining
    from social_media.newsletters
    where campaign_run_id = v_nl.campaign_run_id
      and status not in ('approved', 'published', 'cancelled');

    if v_remaining = 0 then
      update social_media.campaign_runs
      set status = 'completed',
          completed_at = coalesce(completed_at, now())
      where id = v_nl.campaign_run_id
        and status in ('creating_content', 'pending_content_review');
    end if;
  elsif p_decision = 'changes_requested' then
    update social_media.campaign_runs
    set status = 'pending_content_review',
        completed_at = null
    where id = v_nl.campaign_run_id
      and status = 'completed';
  end if;

  return v_nl;
end;
$$;

-- ----------------------------------------------------------------------------
-- HUMAN-ONLY RPC 4: cancel_campaign_run
-- ----------------------------------------------------------------------------
create or replace function social_media.cancel_campaign_run(
  p_run_id uuid,
  p_reason text default null,
  p_idempotency_key text default null
)
returns social_media.campaign_runs
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_profile_id uuid;
  v_role text;
  v_run social_media.campaign_runs;
begin
  v_profile_id := social_media.current_operator_profile_id();
  v_role := social_media.current_operator_role();

  if v_profile_id is null or v_role not in ('operations_manager', 'super_admin', 'reviewer') then
    raise exception 'UNAUTHORIZED: Human reviewer session required' using errcode = '42501';
  end if;

  select * into v_run
  from social_media.campaign_runs
  where id = p_run_id
  for update;

  if not found then
    raise exception 'Campaign run not found' using errcode = 'P0002';
  end if;

  if v_run.status = 'cancelled' then
    return v_run;
  end if;

  update social_media.campaign_runs
  set status = 'cancelled',
      completed_at = now(),
      claimed_by = null,
      claim_token = null,
      lease_expires_at = null,
      error_message = nullif(btrim(coalesce(p_reason, '')), '')
  where id = p_run_id
  returning * into v_run;

  update social_media.posts
  set status = 'cancelled',
      approved_version = null,
      claimed_by = null,
      claim_token = null,
      lease_expires_at = null
  where campaign_run_id = p_run_id
    and status not in ('published', 'cancelled');

  update social_media.newsletters
  set status = 'cancelled',
      approved_version = null,
      claimed_by = null,
      claim_token = null,
      lease_expires_at = null
  where campaign_run_id = p_run_id
    and status not in ('published', 'cancelled');

  insert into social_media.activity_logs (
    campaign_run_id, actor_type, actor_id, action,
    entity_type, entity_id, entity_version, idempotency_key, status, details
  ) values (
    v_run.id, 'human', v_profile_id::text, 'run_cancelled',
    'campaign_run', v_run.id, v_run.plan_version, p_idempotency_key, 'succeeded',
    jsonb_build_object('reason', nullif(btrim(coalesce(p_reason, '')), ''))
  );

  return v_run;
end;
$$;

-- ----------------------------------------------------------------------------
-- AGENT RPC 5: claim_campaign_run (B1 social / B4 newsletter)
-- ----------------------------------------------------------------------------
create or replace function social_media.claim_campaign_run(
  p_job_code text,
  p_claimed_by text,
  p_lease_seconds integer default 900
)
returns setof social_media.campaign_runs
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_campaign_type text;
  v_token uuid := gen_random_uuid();
  v_run social_media.campaign_runs;
  v_emp_id uuid;
begin
  if p_job_code = 'B1' then
    v_campaign_type := 'social';
  elsif p_job_code = 'B4' then
    v_campaign_type := 'newsletter';
  else
    raise exception 'claim_campaign_run only accepts B1 or B4';
  end if;

  select * into v_run
  from social_media.campaign_runs
  where (campaign_snapshot->>'campaign_type') = v_campaign_type
    and attempt_count < 3
    and (next_retry_at is null or next_retry_at <= now())
    and (
      status in ('pending_planning', 'plan_needs_revision')
      or (status = 'planning' and (lease_expires_at is null or lease_expires_at < now()))
    )
  order by created_at asc
  limit 1
  for update skip locked;

  if not found then
    return;
  end if;

  update social_media.campaign_runs
  set status = 'planning',
      claimed_by = p_claimed_by,
      claim_token = v_token,
      lease_expires_at = now() + make_interval(secs => greatest(60, least(p_lease_seconds, 3600))),
      attempt_count = attempt_count + 1,
      started_at = coalesce(started_at, now())
  where id = v_run.id
  returning * into v_run;

  v_emp_id := social_media.employee_id_for_job(p_job_code);

  insert into social_media.activity_logs (
    campaign_run_id, employee_id, actor_type, actor_id, job_code,
    action, entity_type, entity_id, entity_version, status, details
  ) values (
    v_run.id, v_emp_id, 'agent', p_claimed_by, p_job_code,
    'execution_started', 'campaign_run', v_run.id, v_run.plan_version, 'info',
    jsonb_build_object('attempt_count', v_run.attempt_count, 'lease_expires_at', v_run.lease_expires_at)
  );

  return next v_run;
end;
$$;

-- ----------------------------------------------------------------------------
-- AGENT RPC 6: submit_campaign_plan (B1 / B4)
-- ----------------------------------------------------------------------------
create or replace function social_media.submit_campaign_plan(
  p_run_id uuid,
  p_claim_token uuid,
  p_plan jsonb,
  p_shortages_found boolean default false,
  p_execution_id text default null,
  p_idempotency_key text default null,
  p_job_code text default 'B1'
)
returns social_media.campaign_runs
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_run social_media.campaign_runs;
  v_deliv jsonb;
  v_next_version integer;
  v_has_shortages boolean;
  v_next_status text;
  v_emp_id uuid;
  v_prev_plan jsonb;
  v_notify_key text;
begin
  if p_job_code not in ('B1', 'B4') then
    raise exception 'submit_campaign_plan only accepts B1 or B4';
  end if;

  if p_plan is null or jsonb_typeof(p_plan) <> 'object' then
    raise exception 'plan must be a JSON object';
  end if;

  select * into v_run
  from social_media.campaign_runs
  where id = p_run_id
  for update;

  if not found then
    raise exception 'Campaign run not found' using errcode = 'P0002';
  end if;

  if v_run.claim_token is distinct from p_claim_token or v_run.status <> 'planning' then
    raise exception 'STALE_CLAIM: Invalid or expired claim token for campaign run %', p_run_id
      using errcode = '40001';
  end if;

  -- Validate all referenced Division A records inside plan.deliverables
  if jsonb_typeof(coalesce(p_plan->'deliverables', '[]'::jsonb)) <> 'array' then
    raise exception 'plan.deliverables must be a JSON array';
  end if;

  for v_deliv in select * from jsonb_array_elements(coalesce(p_plan->'deliverables', '[]'::jsonb)) loop
    if v_deliv ? 'source_references' then
      perform social_media.validate_source_references(v_deliv->'source_references');
    end if;
  end loop;

  v_prev_plan := v_run.plan;
  v_next_version := v_run.plan_version + 1;
  v_has_shortages := p_shortages_found or jsonb_array_length(coalesce(p_plan->'shortages', '[]'::jsonb)) > 0;
  v_next_status := case when v_has_shortages then 'insufficient_content' else 'pending_plan_review' end;
  v_emp_id := social_media.employee_id_for_job(p_job_code);
  v_notify_key := format('notify:plan_review:%s:v%s', v_run.id, v_next_version);

  update social_media.campaign_runs
  set plan = jsonb_set(p_plan, '{version}', to_jsonb(v_next_version), true),
      plan_version = v_next_version,
      approved_plan_version = null,
      status = v_next_status,
      claimed_by = null,
      claim_token = null,
      lease_expires_at = null,
      next_retry_at = null,
      error_message = null
  where id = p_run_id
  returning * into v_run;

  insert into social_media.activity_logs (
    campaign_run_id, employee_id, actor_type, actor_id, job_code,
    action, entity_type, entity_id, entity_version, execution_id,
    idempotency_key, status, details
  ) values (
    v_run.id, v_emp_id, 'agent', coalesce(p_execution_id, p_job_code), p_job_code,
    'plan_submitted', 'campaign_run', v_run.id, v_next_version, p_execution_id,
    p_idempotency_key, 'succeeded',
    case
      when v_prev_plan is not null then jsonb_build_object(
        'previous_version', v_next_version - 1,
        'new_version', v_next_version,
        'previous_snapshot', v_prev_plan,
        'shortages_found', v_has_shortages
      )
      else jsonb_build_object('new_version', v_next_version, 'shortages_found', v_has_shortages)
    end
  );

  insert into social_media.activity_logs (
    campaign_run_id, employee_id, actor_type, actor_id, job_code,
    action, entity_type, entity_id, entity_version, execution_id,
    idempotency_key, status, details
  ) values (
    v_run.id, v_emp_id, 'system', 'system', p_job_code,
    'notification_requested', 'notification', v_run.id, v_next_version, p_execution_id,
    v_notify_key, 'pending',
    jsonb_build_object(
      'notification_type', case when v_has_shortages then 'insufficient_content' else 'plan_review' end,
      'subject', format('Content Planning – %s – %s', coalesce(v_run.campaign_snapshot->>'name', 'Campaign'), v_next_status),
      'action_url', format('/division-b/campaigns/%s/runs/%s', v_run.campaign_id, v_run.id)
    )
  )
  on conflict (idempotency_key) where idempotency_key is not null do nothing;

  return v_run;
end;
$$;

-- ----------------------------------------------------------------------------
-- AGENT RPC 7: claim_deliverable (B2/B3 posts, B5 newsletters)
-- ----------------------------------------------------------------------------
create or replace function social_media.claim_deliverable(
  p_entity_type text,
  p_job_code text,
  p_claimed_by text,
  p_lease_seconds integer default 900
)
returns jsonb
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_token uuid := gen_random_uuid();
  v_post social_media.posts;
  v_nl social_media.newsletters;
  v_emp_id uuid;
begin
  if p_entity_type = 'post' then
    if p_job_code not in ('B2', 'B3') then
      raise exception 'Post claims require B2 or B3';
    end if;

    select p.* into v_post
    from social_media.posts p
    join social_media.campaign_runs r on r.id = p.campaign_run_id
    where r.status in ('creating_content', 'pending_content_review')
      and r.approved_plan_version = r.plan_version
      and p.attempt_count < 3
      and (p.next_retry_at is null or p.next_retry_at <= now())
      and (
        (p_job_code = 'B2' and (p.status = 'pending' or (p.status = 'preparing' and p.version = 0 and coalesce(p.lease_expires_at, '-infinity'::timestamptz) < now())))
        or
        (p_job_code = 'B3' and (p.status = 'needs_revision' or (p.status = 'preparing' and p.version > 0 and coalesce(p.lease_expires_at, '-infinity'::timestamptz) < now())))
      )
    order by p.created_at asc
    limit 1
    for update of p skip locked;

    if not found then
      return null;
    end if;

    update social_media.posts
    set status = 'preparing',
        claimed_by = p_claimed_by,
        claim_token = v_token,
        lease_expires_at = now() + make_interval(secs => greatest(60, least(p_lease_seconds, 3600))),
        attempt_count = attempt_count + 1
    where id = v_post.id
    returning * into v_post;

    v_emp_id := social_media.employee_id_for_job(p_job_code);
    insert into social_media.activity_logs (
      campaign_run_id, employee_id, actor_type, actor_id, job_code,
      action, entity_type, entity_id, entity_version, status, details
    ) values (
      v_post.campaign_run_id, v_emp_id, 'agent', p_claimed_by, p_job_code,
      'execution_started', 'post', v_post.id, v_post.version, 'info',
      jsonb_build_object('attempt_count', v_post.attempt_count, 'lease_expires_at', v_post.lease_expires_at)
    );

    return to_jsonb(v_post);

  elsif p_entity_type = 'newsletter' then
    if p_job_code <> 'B5' then
      raise exception 'Newsletter claims require B5';
    end if;

    select n.* into v_nl
    from social_media.newsletters n
    join social_media.campaign_runs r on r.id = n.campaign_run_id
    where r.status in ('creating_content', 'pending_content_review')
      and r.approved_plan_version = r.plan_version
      and n.attempt_count < 3
      and (n.next_retry_at is null or n.next_retry_at <= now())
      and (
        n.status in ('pending', 'needs_revision')
        or (n.status = 'preparing' and coalesce(n.lease_expires_at, '-infinity'::timestamptz) < now())
      )
    order by n.created_at asc
    limit 1
    for update of n skip locked;

    if not found then
      return null;
    end if;

    update social_media.newsletters
    set status = 'preparing',
        claimed_by = p_claimed_by,
        claim_token = v_token,
        lease_expires_at = now() + make_interval(secs => greatest(60, least(p_lease_seconds, 3600))),
        attempt_count = attempt_count + 1
    where id = v_nl.id
    returning * into v_nl;

    v_emp_id := social_media.employee_id_for_job('B5');
    insert into social_media.activity_logs (
      campaign_run_id, employee_id, actor_type, actor_id, job_code,
      action, entity_type, entity_id, entity_version, status, details
    ) values (
      v_nl.campaign_run_id, v_emp_id, 'agent', p_claimed_by, 'B5',
      'execution_started', 'newsletter', v_nl.id, v_nl.version, 'info',
      jsonb_build_object('attempt_count', v_nl.attempt_count, 'lease_expires_at', v_nl.lease_expires_at)
    );

    return to_jsonb(v_nl);
  else
    raise exception 'Unsupported entity_type: %', p_entity_type;
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- AGENT RPC 8: submit_deliverable (B2/B3 posts, B5 newsletters)
-- Preserves immutable previous_snapshot inside activity_logs on revisions.
-- ----------------------------------------------------------------------------
create or replace function social_media.submit_deliverable(
  p_entity_type text,
  p_entity_id uuid,
  p_claim_token uuid,
  p_payload jsonb,
  p_execution_id text default null,
  p_idempotency_key text default null,
  p_job_code text default 'B2'
)
returns jsonb
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_post social_media.posts;
  v_nl social_media.newsletters;
  v_prev_snapshot jsonb;
  v_next_version integer;
  v_emp_id uuid;
  v_pending_count integer;
  v_notify_key text;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'payload must be a JSON object';
  end if;

  if p_payload ? 'source_references' then
    perform social_media.validate_source_references(p_payload->'source_references');
  end if;

  v_emp_id := social_media.employee_id_for_job(p_job_code);

  if p_entity_type = 'post' then
    select * into v_post from social_media.posts where id = p_entity_id for update;
    if not found then
      raise exception 'Post not found' using errcode = 'P0002';
    end if;
    if v_post.claim_token is distinct from p_claim_token or v_post.status <> 'preparing' then
      raise exception 'STALE_CLAIM: Invalid or expired claim token for post %', p_entity_id
        using errcode = '40001';
    end if;

    v_next_version := v_post.version + 1;
    if v_post.version > 0 then
      v_prev_snapshot := jsonb_build_object(
        'title', v_post.title,
        'captions', v_post.captions,
        'media', v_post.media,
        'hashtags', v_post.hashtags,
        'source_references', v_post.source_references
      );
    end if;

    update social_media.posts
    set title = coalesce(nullif(btrim(p_payload->>'title'), ''), v_post.title),
        captions = coalesce(p_payload->'captions', v_post.captions),
        media = coalesce(p_payload->'media', v_post.media),
        hashtags = case
          when p_payload ? 'hashtags' and jsonb_typeof(p_payload->'hashtags') = 'array'
            then array(select jsonb_array_elements_text(p_payload->'hashtags'))
          else v_post.hashtags
        end,
        source_references = coalesce(p_payload->'source_references', v_post.source_references),
        version = v_next_version,
        approved_version = null,
        status = 'pending_review',
        claimed_by = null,
        claim_token = null,
        lease_expires_at = null,
        next_retry_at = null,
        error_message = null
    where id = p_entity_id
    returning * into v_post;

    insert into social_media.activity_logs (
      campaign_run_id, employee_id, actor_type, actor_id, job_code,
      action, entity_type, entity_id, entity_version, execution_id,
      idempotency_key, status, details
    ) values (
      v_post.campaign_run_id, v_emp_id, 'agent', coalesce(p_execution_id, p_job_code), p_job_code,
      case when v_prev_snapshot is not null then 'content_revised' else 'content_created' end,
      'post', v_post.id, v_next_version, p_execution_id, p_idempotency_key, 'succeeded',
      case
        when v_prev_snapshot is not null then jsonb_build_object(
          'previous_version', v_next_version - 1,
          'new_version', v_next_version,
          'feedback', v_post.review_feedback,
          'previous_snapshot', v_prev_snapshot
        )
        else jsonb_build_object('new_version', v_next_version)
      end
    );

    v_notify_key := format('notify:post_review:%s:v%s', v_post.id, v_next_version);
    insert into social_media.activity_logs (
      campaign_run_id, employee_id, actor_type, actor_id, job_code,
      action, entity_type, entity_id, entity_version, execution_id,
      idempotency_key, status, details
    ) values (
      v_post.campaign_run_id, v_emp_id, 'system', 'system', p_job_code,
      'notification_requested', 'notification', v_post.id, v_next_version, p_execution_id,
      v_notify_key, 'pending',
      jsonb_build_object(
        'notification_type', case when v_prev_snapshot is not null then 'post_revised' else 'post_review' end,
        'subject', format('Content Review – %s (v%s)', coalesce(v_post.title, v_post.deliverable_key), v_next_version),
        'action_url', format('/division-b/content-studio/%s', v_post.id)
      )
    )
    on conflict (idempotency_key) where idempotency_key is not null do nothing;

    select count(*) into v_pending_count
    from social_media.posts
    where campaign_run_id = v_post.campaign_run_id
      and status in ('pending', 'preparing');

    if v_pending_count = 0 then
      update social_media.campaign_runs
      set status = 'pending_content_review'
      where id = v_post.campaign_run_id
        and status = 'creating_content';
    end if;

    return to_jsonb(v_post);

  elsif p_entity_type = 'newsletter' then
    select * into v_nl from social_media.newsletters where id = p_entity_id for update;
    if not found then
      raise exception 'Newsletter not found' using errcode = 'P0002';
    end if;
    if v_nl.claim_token is distinct from p_claim_token or v_nl.status <> 'preparing' then
      raise exception 'STALE_CLAIM: Invalid or expired claim token for newsletter %', p_entity_id
        using errcode = '40001';
    end if;

    v_next_version := v_nl.version + 1;
    if v_nl.version > 0 then
      v_prev_snapshot := jsonb_build_object(
        'subject', v_nl.subject,
        'preview_text', v_nl.preview_text,
        'content', v_nl.content,
        'media', v_nl.media,
        'html_content', v_nl.html_content,
        'plain_text', v_nl.plain_text,
        'source_references', v_nl.source_references
      );
    end if;

    update social_media.newsletters
    set subject = coalesce(nullif(btrim(p_payload->>'subject'), ''), v_nl.subject),
        preview_text = case when p_payload ? 'preview_text' then p_payload->>'preview_text' else v_nl.preview_text end,
        content = coalesce(p_payload->'content', v_nl.content),
        media = coalesce(p_payload->'media', v_nl.media),
        html_content = case when p_payload ? 'html_content' then p_payload->>'html_content' else v_nl.html_content end,
        plain_text = case when p_payload ? 'plain_text' then p_payload->>'plain_text' else v_nl.plain_text end,
        audience_reference = case when p_payload ? 'audience_reference' then p_payload->>'audience_reference' else v_nl.audience_reference end,
        source_references = coalesce(p_payload->'source_references', v_nl.source_references),
        version = v_next_version,
        approved_version = null,
        status = 'pending_review',
        claimed_by = null,
        claim_token = null,
        lease_expires_at = null,
        next_retry_at = null,
        error_message = null
    where id = p_entity_id
    returning * into v_nl;

    insert into social_media.activity_logs (
      campaign_run_id, employee_id, actor_type, actor_id, job_code,
      action, entity_type, entity_id, entity_version, execution_id,
      idempotency_key, status, details
    ) values (
      v_nl.campaign_run_id, v_emp_id, 'agent', coalesce(p_execution_id, 'B5'), 'B5',
      case when v_prev_snapshot is not null then 'content_revised' else 'content_created' end,
      'newsletter', v_nl.id, v_next_version, p_execution_id, p_idempotency_key, 'succeeded',
      case
        when v_prev_snapshot is not null then jsonb_build_object(
          'previous_version', v_next_version - 1,
          'new_version', v_next_version,
          'feedback', v_nl.review_feedback,
          'previous_snapshot', v_prev_snapshot
        )
        else jsonb_build_object('new_version', v_next_version)
      end
    );

    v_notify_key := format('notify:newsletter_review:%s:v%s', v_nl.id, v_next_version);
    insert into social_media.activity_logs (
      campaign_run_id, employee_id, actor_type, actor_id, job_code,
      action, entity_type, entity_id, entity_version, execution_id,
      idempotency_key, status, details
    ) values (
      v_nl.campaign_run_id, v_emp_id, 'system', 'system', 'B5',
      'notification_requested', 'notification', v_nl.id, v_next_version, p_execution_id,
      v_notify_key, 'pending',
      jsonb_build_object(
        'notification_type', case when v_prev_snapshot is not null then 'newsletter_revised' else 'newsletter_review' end,
        'subject', format('Newsletter Draft Review – %s (v%s)', coalesce(v_nl.subject, v_nl.deliverable_key), v_next_version),
        'action_url', format('/division-b/newsletters/%s', v_nl.id)
      )
    )
    on conflict (idempotency_key) where idempotency_key is not null do nothing;

    select count(*) into v_pending_count
    from social_media.newsletters
    where campaign_run_id = v_nl.campaign_run_id
      and status in ('pending', 'preparing');

    if v_pending_count = 0 then
      update social_media.campaign_runs
      set status = 'pending_content_review'
      where id = v_nl.campaign_run_id
        and status = 'creating_content';
    end if;

    return to_jsonb(v_nl);
  else
    raise exception 'Unsupported entity_type: %', p_entity_type;
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- AGENT RPC 9: fail_claim (bounded retry backoff or terminal failed)
-- ----------------------------------------------------------------------------
create or replace function social_media.fail_claim(
  p_entity_type text,
  p_entity_id uuid,
  p_claim_token uuid,
  p_error_message text,
  p_retryable boolean default true,
  p_execution_id text default null,
  p_job_code text default null
)
returns void
language plpgsql
security definer
set search_path = social_media, public, pg_temp
as $$
declare
  v_attempts integer;
  v_run_id uuid;
  v_version integer;
  v_next_retry timestamptz;
  v_emp_id uuid;
begin
  v_emp_id := case when p_job_code is not null then social_media.employee_id_for_job(p_job_code) else null end;

  if p_entity_type = 'campaign_run' then
    select attempt_count, id, plan_version into v_attempts, v_run_id, v_version
    from social_media.campaign_runs
    where id = p_entity_id and claim_token = p_claim_token
    for update;
    if not found then
      raise exception 'STALE_CLAIM: Invalid claim token for campaign run %', p_entity_id using errcode = '40001';
    end if;
    v_next_retry := case
      when not p_retryable or v_attempts >= 3 then null
      when v_attempts = 1 then now() + interval '2 minutes'
      else now() + interval '10 minutes'
    end;
    update social_media.campaign_runs
    set status = case
          when not p_retryable or v_attempts >= 3 then 'failed'
          when plan_version > 0 then 'plan_needs_revision'
          else 'pending_planning'
        end,
        claimed_by = null,
        claim_token = null,
        lease_expires_at = null,
        next_retry_at = v_next_retry,
        error_message = left(coalesce(p_error_message, 'Execution failed'), 2000)
    where id = p_entity_id;

  elsif p_entity_type = 'post' then
    select attempt_count, campaign_run_id, version into v_attempts, v_run_id, v_version
    from social_media.posts
    where id = p_entity_id and claim_token = p_claim_token
    for update;
    if not found then
      raise exception 'STALE_CLAIM: Invalid claim token for post %', p_entity_id using errcode = '40001';
    end if;
    v_next_retry := case
      when not p_retryable or v_attempts >= 3 then null
      when v_attempts = 1 then now() + interval '2 minutes'
      else now() + interval '10 minutes'
    end;
    update social_media.posts
    set status = case
          when not p_retryable or v_attempts >= 3 then 'failed'
          when version > 0 then 'needs_revision'
          else 'pending'
        end,
        claimed_by = null,
        claim_token = null,
        lease_expires_at = null,
        next_retry_at = v_next_retry,
        error_message = left(coalesce(p_error_message, 'Execution failed'), 2000)
    where id = p_entity_id;

  elsif p_entity_type = 'newsletter' then
    select attempt_count, campaign_run_id, version into v_attempts, v_run_id, v_version
    from social_media.newsletters
    where id = p_entity_id and claim_token = p_claim_token
    for update;
    if not found then
      raise exception 'STALE_CLAIM: Invalid claim token for newsletter %', p_entity_id using errcode = '40001';
    end if;
    v_next_retry := case
      when not p_retryable or v_attempts >= 3 then null
      when v_attempts = 1 then now() + interval '2 minutes'
      else now() + interval '10 minutes'
    end;
    update social_media.newsletters
    set status = case
          when not p_retryable or v_attempts >= 3 then 'failed'
          when version > 0 then 'needs_revision'
          else 'pending'
        end,
        claimed_by = null,
        claim_token = null,
        lease_expires_at = null,
        next_retry_at = v_next_retry,
        error_message = left(coalesce(p_error_message, 'Execution failed'), 2000)
    where id = p_entity_id;
  else
    raise exception 'Unsupported entity_type: %', p_entity_type;
  end if;

  insert into social_media.activity_logs (
    campaign_run_id, employee_id, actor_type, actor_id, job_code,
    action, entity_type, entity_id, entity_version, execution_id, status, details
  ) values (
    v_run_id, v_emp_id, 'agent', coalesce(p_execution_id, p_job_code, 'agent'), p_job_code,
    'execution_failed', p_entity_type, p_entity_id, v_version, p_execution_id, 'failed',
    jsonb_build_object(
      'error_message', left(coalesce(p_error_message, 'Execution failed'), 2000),
      'attempt_count', v_attempts,
      'retryable', (p_retryable and v_attempts < 3),
      'next_retry_at', v_next_retry
    )
  );
end;
$$;
