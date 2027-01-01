# Division B — Testing, Implementation Status & Cutover

## Milestone Status

| Milestone | Status | Notes |
|---|---|---|
| **B-M01 — Database Foundation** | Authored (not applied live) | Migrations `0014`–`0016` created in `platform/supabase/migrations/`; `config.toml` updated. Live push & PostgREST exposure pending migration-owner approval. |
| **B-M02 — Campaign Management** | Implemented (code complete) | CRUD, duplicate, lifecycle, run snapshot launch, plan review UI, `review_campaign_plan` RPC wiring, B1/B4 agent APIs. |
| **B-M03 — Social Media Content** | Implemented (code complete) | Content Studio, caption tabs, Cloudinary URL rendering, snapshot history, `review_post` RPC wiring, B2/B3 agent APIs. |
| **B-M04 — Newsletter Management** | Implemented (code complete) | Newsletter list/detail, sections, sandboxed HTML preview, plain text, snapshot history, `review_newsletter` RPC wiring, B5 agent APIs. |
| **B-M05 — Unified Management** | Implemented (code complete) | Division B Overview, Unified `/human-review` filter, Calendar, Employees, Activity Logs, Gmail notification logging endpoint. |
| **B-M06 — Testing & Integration** | Code verified locally; live DB/Gemini pending | Unit tests, typecheck, lint, and production build verified below; live DB + Gemini E2E pending migration & task cutover. |

## Applying Migrations (Designated Migration Owner)

1. Apply `0014_division_b_schema.sql`, `0015_division_b_rpcs.sql`, and `0016_division_b_rls_and_views.sql` to `nvAutomaiton` (`ycufxocevruavnwxfzvy`) in order.
2. In **Supabase Dashboard → Project Settings → Data API → Exposed schemas**, add `social_media` alongside `public, graphql_public`.
3. Set `DIVB_B1_TOKEN_HASH` … `DIVB_B5_TOKEN_HASH` (SHA-256 hex digests of unique generated Bearer tokens) in Hive server env vars (Vercel / `.env.local`). Never commit raw tokens.
4. Confirm Division B tables behave properly in read/write smoke tests before enabling Gemini schedules.

## Legacy Cutover & Rollback Checklist

- Inventory all live Gemini B1–B11 tasks, schedules, and connectors.
- Confirm no legacy `public.social_media_posts` archive exists elsewhere (live DB already returns 404).
- Pause any conflicting legacy B-Series schedules prior to enabling B1–B5.
- Run one controlled end-to-end social run and one newsletter run with publishing/sending disabled.
- Record verified Gemini task IDs in `social_media.employees.gemini_job_references`.
- **Rollback:** Pause B1–B5 schedules and unset `DIVB_B*_TOKEN_HASH`. Division A and Division C are unaffected because zero changes were made to `public.events`, `public.businesses`, `public.offers`, `public.magazines`, `public.review_batches`, `public.review_decisions`, or `public.outreach_*`.

## Verification Evidence

- **Vitest (`pnpm test`):** 5 test files, **35/35 tests passed** (`division-b.test.ts`: 18/18; Division A regression: 17/17).
- **Typecheck (`pnpm typecheck`):** Passed (`tsc --noEmit`, 0 errors).
- **ESLint (Division B + modified files):** Passed (0 errors, 0 warnings). *(Note: running `eslint .` scans pre-existing `.next-build/` artifacts.)*
- **Production Build (`pnpm build`):** Passed (Next.js 15.5.29, 80/80 routes compiled cleanly; zero errors).
- **Live DB Status:** Migrations `0014`–`0016` have **not** been pushed to live `ycufxocevruavnwxfzvy` yet. No live Division A, Division C, or Gemini scheduled task data was modified.
- **Not Yet Tested Live:** Executing SQL migrations on Postgres, PostgREST `social_media` exposure, live browser session E2E with authenticated operator JWTs, and live Gemini B1–B5 scheduled task calls (Cloudinary MCP + Gmail connector).
