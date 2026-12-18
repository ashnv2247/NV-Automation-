# Root Cause Analysis — Hive Workflow Persistence & Automation Audit

**Date:** 2026-12-18  
**Scope:** End-to-end lifecycle across Stage 1 (Screening), Stage 2 (Content Preparation), Independent QA, Stage 3 (Publishing), Activity/Audit Logs, and External Agent APIs.

---

## Summary of Critical Reported Issues & Confirmed Root Causes

### 1 & 2. Bulk approval of Business Profiles completes without visible errors, yet changes do not persist after refreshing; 3 business profiles moved from Pending Screening to Accepted remained Pending Screening
- **Root Causes:**
  1. `bulkTransitionRecords` in `src/modules/canonical/canonical.service.ts` silently ignored missing IDs and returned HTTP `200` with `updated_count: 0` when zero eligible rows were updated.
  2. `handleBulkAction` in `src/components/canonical/canonical-grid-page.tsx` did not check `res.ok` or `updated_count === 0`—it displayed `"Updated 0 record(s) to Accepted."` as a success banner.
  3. `refreshGrid()` only invalidated `["canonical", type]`, leaving Stage 2 (`["stage2-list"]`), Dashboard (`["ops-dashboard"]`), Reviews (`["ops-review-queue"]`), and Audit (`["ops-audit"]`) caches stale.
  4. `bulkTransitionRecords` did not write any entries to `public.audit_logs`.

### 3. Stage 2 Content Preparation displays zero approved records
- **Root Causes:**
  1. `stage2-preparation-workspace.tsx` defaulted to `type = "event"` only (no `"all"` view across Events, Business Profiles, and Offers). Switching to `Offers` showed 0 records because `public.offers` had 0 rows.
  2. `useQuery` in `stage2-preparation-workspace.tsx` did not check `res.ok || json.success`, silently returning `{ items: [], total: 0 }` on any API error instead of surfacing an error state.
  3. `runStage2Action` rendered `banner` behind the `z-50` modal, hiding mutation errors from the operator.

### 4. Individual Edit buttons are not functioning correctly
- **Root Causes:**
  1. `handleSaveDrawer` in `canonical-grid-page.tsx` sent the entire `activeRecord` object in `patch`, and the `Workflow Status` `<select>` displayed all 5 statuses—including invalid transitions (`isValidTransition` rejected them with `409 INVALID_STATE_TRANSITION`).
  2. Error messages from `handleSaveDrawer` and `handlePublishToNV` were only written to `feedbackBanner` behind the `z-50` modal, making failed saves appear as if the Edit modal did nothing.
  3. Many canonical fields (`address`, `organizer`, `ticket_url`, `email`, `website_url`) were missing from the Edit modal.

### 5. The "All Statuses" filter on the publishing operations page incorrectly returns zero records
- **Root Cause:**
  - `/operations/publishing` passes `stage="publishing"` to `listCanonicalRecords` (`src/modules/canonical/canonical.service.ts`).
  - When `"All statuses"` (`statusFilter = ""`) was selected, `listCanonicalRecords` filtered by `STAGE_STATUSES["publishing"]` = `["ready_to_publish"]`.
  - In the live database, `businesses` had 0 `ready_to_publish` rows (`18 pending_screening`, `4 preparing`), and `events` had `Coogee Carols` with `is_published = true` while `status = "preparing"`. Thus `"All statuses"` returned 0 businesses and hid already-published records whose status had drifted.

### 6. No documented independent QA approvals are available
- **Root Causes:**
  1. `/reviews` (`src/app/(dashboard)/reviews/page.tsx`) and `/api/ops/reviews` were wired to the legacy in-memory `getOpsStore()` (`content_items`, which had 0 rows) instead of the canonical `events`, `businesses`, and `offers` tables in Supabase.
  2. No version-bound QA decision state or QA invalidation on material edit existed in `canonical.service.ts` or `stage2.service.ts`, and publishing did not enforce QA approval.

### 7. Activity and audit logs appear empty
- **Root Cause:**
  - `/api/ops/audit` called `listAuditLogs()` in `src/modules/audit/audit.service.ts`, which read exclusively from the ephemeral in-memory `getOpsStore().state.auditLogs` array.
  - Meanwhile, PostgreSQL `public.audit_logs` already contained 43 persisted rows, and `canonical.service.ts` did not write to `public.audit_logs` on canonical mutations.

### 8. Some published records remain in `preparing` status
- **Root Cause:**
  - Live database inspection confirmed `Coogee Carols` had `is_published = true` with `status = "preparing"` and `preparation_status = "in_progress"`.
  - `publishCanonicalRecordToNV` and `recordExternalPublicationOutcome` did not synchronize `status = "ready_to_publish"`, `preparation_status = "ready"`, and `website_status = "published"` upon successful publication.

### 9. Permanent Cloudinary image storage is missing from prepared records
- **Root Cause (External Environment Blocker):**
  - `.env.local` does not define `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, or `CLOUDINARY_API_SECRET`.
  - `cloudinary.service.ts` therefore falls back to Supabase Storage (`ops-media`, `image_storage_provider = "supabase_fallback"`), and several existing `events` rows only have external `image_url` values.
  - Per operator instruction, external/missing Cloudinary images are now treated as optional recommendations for Website/Facebook/Email readiness so content can still be committed and published.
