# Implementation Plan — Hive Workflow Audit & Repair

## Completed Phases

1. **Phase 1 — Root-Cause Investigation**
   - Audited all frontend components (`canonical-grid-page.tsx`, `stage2-preparation-workspace.tsx`, `reviews/page.tsx`, `activity/page.tsx`), API routes (`/api/ops/*`, `/api/v1/*`), services (`canonical.service.ts`, `stage2.service.ts`, `audit.service.ts`, `auth.service.ts`), and live Supabase tables (`events`, `businesses`, `offers`, `audit_logs`, `profiles`, `agents`, `agent_credentials`).
2. **Phase 2 — Workflow Transition Repairs**
   - Standardized transition validation via `isValidTransition` in `src/modules/canonical/workflow.ts`.
   - Updated `bulkTransitionRecords` to report `requested_count`, `updated_count`, `skipped_count`, `failed_count`, `skipped`, and `failed` (including missing IDs).
   - Fixed `listCanonicalRecords` for `stage = "publishing"` to query `status.eq.ready_to_publish,is_published.eq.true`.
   - Synchronized `status = "ready_to_publish"`, `preparation_status = "ready"`, and `website_status = "published"` on successful publication.
3. **Phase 3 — Independent QA & Persistent Audit Trail**
   - Created `src/modules/canonical/qa.service.ts` storing version-bound QA decisions in `preparation_draft._qa` and immutable `public.audit_logs` records.
   - Enforced QA approval before publishing (`publishCanonicalRecordToNV` and `recordExternalPublicationOutcome`).
   - Added automatic QA invalidation (`qa.invalidated`) when material content fields are modified in `updateCanonicalRecord` or `updatePreparationDraft`.
   - Migrated `audit.service.ts` (`writeAuditLog`, `listAuditLogsFromDb`) and `/api/ops/audit` to PostgreSQL `public.audit_logs`.
4. **Phase 4 — Frontend Reliability**
   - Updated `canonical-grid-page.tsx` with inside-modal error alerts, valid-transition filtering in the status dropdown, expanded edit fields, and zero-row bulk failure handling.
   - Updated `stage2-preparation-workspace.tsx` with an `All Approved` tab, explicit query error handling, inside-modal error alerts, and full editable fields saved via **Save Draft**.
   - Rebuilt `/reviews` (`src/app/(dashboard)/reviews/page.tsx`) and `/api/ops/reviews` to serve the canonical QA queue across Events, Business Profiles, and Offers.
   - Enhanced `/activity` (`src/app/(dashboard)/activity/page.tsx`) to display status transitions, outcomes, and failure reasons.
5. **Phase 5 — Automation Compatibility**
   - Updated `authenticateAgentFromRequest` in `src/modules/auth/auth.service.ts` to verify Bearer tokens against PostgreSQL `agent_credentials`, `agents`, `workflows`, and `agent_permissions` when Supabase is configured.
   - Added `GET /api/v1/qa` and `POST /api/v1/qa` for external AI agents (including Gemini).
6. **Phase 6 & 7 — Verification & Documentation**
   - Added unit tests (`tests/unit/workflow-audit-repairs.test.ts`) and live Supabase integration tests (`tests/integration/workflow-audit-e2e.test.ts`).
   - Verified `npm run typecheck`, `npx eslint`, `npm run build`, and `vitest run`.
