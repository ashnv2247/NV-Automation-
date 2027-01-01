# Division B — Database Contract (`social_media` Schema)

Confirmed against live Supabase `nvAutomaiton` (`ycufxocevruavnwxfzvy`) on 2027-01-01.

## Reconciled Live Audit Facts

- Live Division A business table is **`public.businesses`** (NOT `public.business_profiles`).
- Division A tables (`events`, `businesses`, `offers`, `magazines`) have UUID PKs and no `workflow_status` column; eligibility is **`status = 'approved' AND is_published = true`** (excluding the inconsistent `businesses` row with `status='preparing'` + `is_published=true`).
- `public.profiles` stores `role text` (`super_admin`, `operations_manager`, `reviewer`, `viewer`) and `auth_user_id uuid`.
- `social_media` must be exposed in **Supabase Dashboard → Project Settings → Data API → Exposed schemas** (and `platform/supabase/config.toml`) before PostgREST serves requests (otherwise `PGRST106`).

## Migration Files (`platform/supabase/migrations/`)

1. `0014_division_b_schema.sql` — Schema, 6 tables, triggers (`set_updated_at`, `prevent_campaign_snapshot_mutation`, `prevent_activity_log_mutation`), constraints, partial queue indexes, and Harper/Lisa/Olivia seed rows.
2. `0015_division_b_rpcs.sql` — Auth helpers, allowlisted `validate_source_references`, human-only RPCs, and agent claim/submit/fail RPCs.
3. `0016_division_b_rls_and_views.sql` — RLS policies, least-privilege grants (zero `anon` access), and `social_media.v_eligible_sources`.

## Key Constraints

- `campaigns.status IN ('draft','active','paused','archived')`
- `campaign_runs.status IN ('pending_planning','planning','insufficient_content','pending_plan_review','plan_needs_revision','creating_content','pending_content_review','completed','failed','cancelled')`
- `campaign_runs`: `coverage_end >= coverage_start`, immutable `campaign_snapshot`, `approved_plan_version = plan_version` required for `creating_content` / `pending_content_review` / `completed`.
- `posts` & `newsletters`: `UNIQUE (campaign_run_id, deliverable_key)`, `status IN ('pending','preparing','pending_review','needs_revision','approved','published','failed','cancelled')`, mandatory `review_feedback` when `needs_revision`, `approved_version = version` required for `approved` / `published`.
- `activity_logs`: append-only trigger blocks all `UPDATE`/`DELETE` (including `service_role`); partial unique index on `idempotency_key WHERE idempotency_key IS NOT NULL`.

## RPC Signatures (`SET search_path = social_media, public, pg_temp`)

**Human-only (GRANT EXECUTE to `authenticated` only; verify `auth.uid()` inside RPC):**
- `social_media.review_campaign_plan(p_run_id uuid, p_expected_plan_version integer, p_decision text, p_feedback text, p_idempotency_key text)`
- `social_media.review_post(p_post_id uuid, p_expected_version integer, p_decision text, p_feedback text, p_idempotency_key text)`
- `social_media.review_newsletter(p_newsletter_id uuid, p_expected_version integer, p_decision text, p_feedback text, p_idempotency_key text)`
- `social_media.cancel_campaign_run(p_run_id uuid, p_reason text, p_idempotency_key text)`

**Agent (GRANT EXECUTE to `service_role` only; invoked via scoped `/api/v1/division-b/*`):**
- `social_media.claim_campaign_run(p_job_code text, p_claimed_by text, p_lease_seconds integer)`
- `social_media.submit_campaign_plan(p_run_id uuid, p_claim_token uuid, p_plan jsonb, p_shortages_found boolean, p_execution_id text, p_idempotency_key text, p_job_code text)`
- `social_media.claim_deliverable(p_entity_type text, p_job_code text, p_claimed_by text, p_lease_seconds integer)`
- `social_media.submit_deliverable(p_entity_type text, p_entity_id uuid, p_claim_token uuid, p_payload jsonb, p_execution_id text, p_idempotency_key text, p_job_code text)`
- `social_media.fail_claim(p_entity_type text, p_entity_id uuid, p_claim_token uuid, p_error_message text, p_retryable boolean, p_execution_id text, p_job_code text)`
