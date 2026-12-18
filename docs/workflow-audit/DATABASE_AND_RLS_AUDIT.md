# Database and RLS Audit

## Live Database Baseline (Verified 2026-12-18)
- `public.events`: 20 rows (`13 pending_screening`, `6 preparing`, `1 ready_to_publish`)
- `public.businesses`: 22 rows (`18 pending_screening`, `4 preparing`)
- `public.offers`: 0 rows
- `public.audit_logs`: 43+ rows (append-only trigger `trg_audit_logs_immutable` active)
- `public.canonical_assets`: 13 rows
- `public.profiles`: 3 active operator profiles (`super_admin`, `operations_manager`, `viewer`)
- `public.agents`: 2 active agents (`MUSE-W01`, `MUSE-W04B`)

## RLS & Security Posture
- `public.events`, `public.businesses`, `public.offers`, `public.canonical_assets`, and `public.audit_logs` retain RLS enabled.
- Browser clients never receive `SUPABASE_SERVICE_ROLE_KEY`; all mutations pass through server-side Next.js API routes enforcing `getActiveHumanOperator` (Supabase Auth + `profiles` + `ROLE_PERMISSION_MAP`) or `authenticateAgentFromRequest` (SHA-256 hashed `agent_credentials` + `agent_permissions`).
- `public.audit_logs` enforces immutability via `prevent_audit_mutation()` on `UPDATE` and `DELETE`.

## Schema Notes
- `image_alt_text`, `seo_title`, `seo_description`, `seo_keywords`, and `_qa` are persisted inside `preparation_draft` (JSONB) without altering existing table DDL. `commitPreparedContent` filters `COMMITTABLE_DRAFT_FIELDS` so only existing top-level columns are written during commit.
- Note: `Coogee Carols` in `public.events` was observed with `is_published = true` and `status = 'preparing'` from an earlier run; `listCanonicalRecords(stage="publishing")` now surfaces `is_published = true` records alongside `ready_to_publish`.
