# Workflow Transitions Contract

Single authoritative contract defined in `src/modules/canonical/workflow.ts`:

## Workflow Statuses (`status`)
- `pending_screening` → `accepted` | `rejected`
- `rejected` → `pending_screening`
- `accepted` → `preparing` | `rejected` | `pending_screening`
- `preparing` → `ready_to_publish` | `accepted` | `rejected`
- `ready_to_publish` → `preparing` | `rejected`

## Stage 2 Preparation Statuses (`preparation_status`)
- `pending` → `in_progress` (via `start_preparation` or `update_draft`)
- `in_progress` → `ready` (via `commit`) | `needs_revision` (via `commit_batch` failure or QA `reject`/`request_changes`)
- `ready` → `needs_revision` (via `reopen` or QA `reject`/`request_changes`)

## Independent QA Statuses (`preparation_draft._qa.status`)
- `pending_qa`: Initial state or automatically set when content is materially modified (`qa.invalidated`) or `preparation_version` changes.
- `approved`: Bound to a specific `preparation_version`; required before Stage 3 publishing (`publishCanonicalRecordToNV` or `recordExternalPublicationOutcome` with `success: true`).
- `needs_revision` / `rejected`: Moves `preparation_status` to `needs_revision` and returns `ready_to_publish` records to `preparing`.

## Stage 3 Publishing
- Requires `status === "ready_to_publish"` AND `qa.status === "approved"` for the current `preparation_version`.
- On success, sets `status = "ready_to_publish"`, `preparation_status = "ready"`, `website_status = "published"`, `is_published = true`, and records `canonical.published` in `public.audit_logs`.
