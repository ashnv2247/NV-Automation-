# Division B — Agent Contracts (B1–B5)

All Gemini jobs authenticate against Hive HTTPS endpoints under `/api/v1/division-b/*` using `Authorization: Bearer <token>`, matched against SHA-256 hashes in `DIVB_B1_TOKEN_HASH` … `DIVB_B5_TOKEN_HASH`. Optional `x-execution-id` header tags `activity_logs` and claim ownership.

## Employee Mapping

| Job | Employee | Scope | Allowed Endpoints |
|---|---|---|---|
| **B1** | Harper | Social campaign planning & plan revisions | `eligible-sources`, `runs/claim`, `runs/submit-plan`, `claims/fail`, `notifications/status` |
| **B2** | Lisa | Social post creation from approved plans | `eligible-sources`, `deliverables/init`, `deliverables/claim`, `deliverables/submit`, `claims/fail`, `notifications/status` |
| **B3** | Lisa | Social post revisions from human feedback | `eligible-sources`, `deliverables/claim`, `deliverables/submit`, `claims/fail`, `notifications/status` |
| **B4** | Olivia | Newsletter planning & plan revisions | `eligible-sources`, `runs/claim`, `runs/submit-plan`, `claims/fail`, `notifications/status` |
| **B5** | Olivia | Newsletter drafting & draft revisions | `eligible-sources`, `deliverables/init`, `deliverables/claim`, `deliverables/submit`, `claims/fail`, `notifications/status` |

## API Endpoints

1. `GET /api/v1/division-b/eligible-sources?source_type=&suburb=&limit=` — Read-only Division A published records.
2. `POST /api/v1/division-b/runs/claim` — `{ lease_seconds?: 900 }`. Returns `{ run, no_work }`. Claims `pending_planning`, `plan_needs_revision`, or expired `planning` leases (`attempt_count < 3`).
3. `POST /api/v1/division-b/runs/submit-plan` — `{ run_id, claim_token, job_code, execution_id?, idempotency_key?, shortages_found, plan }`. Validates every `source_references` item against eligible Division A tables; writes `previous_snapshot` if revising; transitions to `pending_plan_review` or `insufficient_content`; emits `notification_requested`.
4. `POST /api/v1/division-b/deliverables/init` — Idempotently inserts `pending` rows into `posts` (B2) or `newsletters` (B5) for approved runs (`ON CONFLICT (campaign_run_id, deliverable_key) DO NOTHING`).
5. `POST /api/v1/division-b/deliverables/claim` — `{ lease_seconds?: 900 }`. Returns `{ entity_type, deliverable, no_work }`.
6. `POST /api/v1/division-b/deliverables/submit` — Submits post (`captions`, `media`, `hashtags`, `title`) or newsletter (`subject`, `preview_text`, `content.sections`, `html_content`, `plain_text`, `media`). Preserves `previous_snapshot` on `version > 0`, clears `approved_version`, sets `pending_review`, emits `notification_requested`.
7. `POST /api/v1/division-b/claims/fail` — `{ entity_type, entity_id, claim_token, error_message, retryable, execution_id? }`. Applies backoff (`+2m`, `+10m`) or terminal `failed` at 3 attempts.
8. `POST /api/v1/division-b/notifications/status` — Records Gmail delivery outcome (`sent` requires `provider_message_id`; `failed` records `error_message`).

## Cloudinary MCP & Gmail Rules

- Upload creative assets through Gemini's **Cloudinary MCP** and submit only verified `https://` URLs + `public_id` + `alt_text`.
- Before sending a Gmail email for a `notification_requested` log entry, check `activity_logs` for a matching `notification_sent` entry using the same base `idempotency_key`.
- If a Gmail send outcome is uncertain, reconcile against Gmail Sent messages before retrying. Never fabricate `provider_message_id`.

## Prohibitions

Agents must never modify `social_media.campaigns`, call human review RPCs, write to `public.*` Division A tables, set `approved` or `published`, or fabricate media/email confirmations.
