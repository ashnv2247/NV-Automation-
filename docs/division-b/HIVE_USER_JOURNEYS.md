# Division B — Hive User Journeys

All routes live inside Hive's existing single-sidebar layout (`platform/src/components/layout/app-shell.tsx`) using `Australia/Sydney` timezone formatting.

## Route Map

| Route | Purpose |
|---|---|
| `/division-b` | Overview — real counts, plans awaiting action, Harper/Lisa/Olivia status, recent activity |
| `/division-b/campaigns` | Reusable campaign templates (search, filter by type/status) |
| `/division-b/campaigns/new` | 4-step Campaign Designer (Basics, Requirements, Targeting & Tone, Review) |
| `/division-b/campaigns/[campaignId]` | Campaign detail, lifecycle actions, duplicate, Start Run modal, run history |
| `/division-b/campaigns/[campaignId]/edit` | Edit campaign template (future runs only) |
| `/division-b/campaigns/[campaignId]/runs/[runId]` | Run detail, Harper/Olivia plan review, shortages, deliverables, activity timeline, cancel/retry |
| `/division-b/content-studio` | Social post grid with status/platform filters and real Cloudinary previews |
| `/division-b/content-studio/[postId]` | Media gallery, FB/IG caption tabs, source links, version snapshot history, Approve / Request Revision |
| `/division-b/calendar` | Scheduled & unscheduled deliverables in `Australia/Sydney` (read-only visibility) |
| `/division-b/newsletters` | Newsletter draft list |
| `/division-b/newsletters/[newsletterId]` | Sections preview, sandboxed HTML iframe (`sandbox=""`), plain-text tab, version history, Approve Final Draft / Request Revision |
| `/division-b/employees` | Harper (B1), Lisa (B2–B3), Olivia (B4–B5) metadata, Gemini links, recent logs |
| `/division-b/activity` | Filterable immutable operational timeline |
| `/human-review` | Unified Human Review (`All divisions` \| `Division A` \| `Division B`) |

## Core Journeys

1. **Social Campaign:** Create social campaign → Activate → Start Run → Harper B1 submits plan → Human approves plan v1 → Lisa B2 creates posts + Cloudinary media → Human reviews posts (requests revision on one → Lisa B3 preserves snapshot & submits v2) → All posts approved (`completed`, **Ready for Distribution**).
2. **Newsletter:** Create newsletter campaign → Activate → Start Run → Olivia B4 submits plan → Human approves plan → Olivia B5 submits draft (sections, HTML, plain text) → Human previews sandboxed HTML & approves final draft (**Ready for Distribution**).
3. **Insufficient Content:** Harper/Olivia flags `insufficient_content` with `plan.shortages` → Human reviews shortages → requests replan or cancels run.
4. **Failure Recovery:** Failed execution displays `error_message` and `attempt_count/3` → bounded automatic retry (`next_retry_at`) or human retry resets unfinished work without duplicating sibling deliverables.
