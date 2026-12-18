# Automation Compatibility — External AI Agents (Including Gemini)

## Authentication & Authorization
- External agents authenticate via `Authorization: Bearer <AGENT_API_KEY>`.
- `authenticateAgentFromRequest` (`src/modules/auth/auth.service.ts`) hashes the key with SHA-256 and verifies it against PostgreSQL `public.agent_credentials`, `public.agents`, `public.workflows`, and `public.agent_permissions` (with in-memory fallback only when Supabase is unconfigured).
- Rate limiting (`checkRateLimit`) and `last_used_at` / `last_seen_at` tracking are enforced per agent.

## Agent Workflow Lifecycle
1. **Discovery & Onboarding:** `GET /api/v1/health`, `GET /api/v1/agents/me/onboarding`, `GET /api/v1/agents/me/docs`.
2. **Stage 1 Submission & Screening:** `GET / POST / PATCH /api/v1/canonical` (`update`, `bulk_transition` with per-record `updated_count`, `skipped_count`, `failed_count`).
3. **Stage 2 Preparation:** `GET / POST /api/v1/stage2` (`start_preparation`, `update_draft` with `expected_version` optimistic concurrency, `commit`, `commit_batch`, `reopen`, `set_channels`).
4. **Independent QA:** `GET / POST /api/v1/qa` (`approve`, `reject`, `request_changes`), bound to `preparation_version` and logged to `public.audit_logs`.
5. **Stage 3 Publishing:** `PATCH /api/v1/canonical` (`action: "report_publication"`) requires `qa.status === "approved"` for the current version and synchronizes `status = "ready_to_publish"`, `preparation_status = "ready"`, and `website_status = "published"`.

## Safety & Concurrency Guarantees
- Optimistic concurrency (`expected_version`) prevents silent overwrites in Stage 2 (`409 VERSION_CONFLICT`).
- Material edits automatically invalidate prior QA approvals (`qa.invalidated`).
- SSRF validation (`validateExternalHttpUrl`, `fetchSafeExternalImage`) protects external URL imports.
- Service-role credentials remain strictly server-side.
