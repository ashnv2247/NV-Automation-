# API Audit — Hive Platform

## Human Operations Endpoints (`/api/ops/*`)

| Endpoint | Method(s) | Auth / Permission | Status & Findings |
|---|---|---|---|
| `/api/ops/canonical` | `GET`, `POST`, `PATCH` | `getActiveHumanOperator` + `events.*` / `businesses.*` / `publications.retry` | Fixed `stage="publishing"` query to include `is_published=true`; `bulk_transition` now returns `requested_count`, `updated_count`, `skipped_count`, `failed_count`; `update` & `publish_nv` write to `public.audit_logs` and enforce QA approval on publish. |
| `/api/ops/stage2` | `GET`, `POST` | `getActiveHumanOperator` + `stage2.service` | Supports `type=all|event|business|offer`, `update_draft` (all canonical + SEO/alt-text fields), `commit`, `reopen`, `set_channels`. Invalidates QA approval on draft edits. |
| `/api/ops/reviews` | `GET`, `POST` | `getActiveHumanOperator` + `events.review` / `businesses.review` | **Repaired:** Migrated from empty in-memory `getOpsStore()` to `qa.service.ts` backed by Supabase `events`, `businesses`, `offers`, and `audit_logs`. |
| `/api/ops/audit` | `GET` | `getActiveHumanOperator` + `audit.read` | **Repaired:** Migrated from in-memory `getOpsStore().state.auditLogs` to PostgreSQL `public.audit_logs` via `listAuditLogsFromDb`. |

## External Agent Endpoints (`/api/v1/*`)

| Endpoint | Method(s) | Auth / Permission | Status & Findings |
|---|---|---|---|
| `/api/v1/canonical` | `GET`, `POST`, `PATCH` | `authenticateAgentFromRequest` (DB `agent_credentials` + fallback) | Supports `update`, `bulk_transition`, `report_publication`. Enforces `QA_APPROVAL_REQUIRED` when reporting `success: true` publication. |
| `/api/v1/stage2` | `GET`, `POST` | `authenticateAgentFromRequest` | Supports `start_preparation`, `update_draft`, `commit`, `commit_batch`, `reopen`, `set_channels` with optimistic concurrency (`expected_version`). |
| `/api/v1/qa` | `GET`, `POST` | `authenticateAgentFromRequest` + `events.review` / `businesses.review` | **Added:** Enables external AI agents to inspect QA queue and submit version-bound `approve`, `reject`, and `request_changes` decisions. |
