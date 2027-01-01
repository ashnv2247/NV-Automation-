# Division B — Architecture

Neighbourhood Voice **Division B (Social Media & Content)** operates as a human-managed AI department using a **6-table `social_media` PostgreSQL schema** isolated from Division A (`public.events`, `public.businesses`, `public.offers`, `public.magazines`) and Division C (`public.outreach_*`).

## System Boundaries

| Layer | Responsibility |
|---|---|
| **Hive (`platform/`, Next.js 15)** | Human management, campaign creation, run launching, content/newsletter previews, mandatory human approvals, calendar, employee directory, activity logs. |
| **Gemini** | Scheduled execution (**B1–B5**), business skills, Division A research, captions/creative generation, **Cloudinary MCP** uploads, **Gmail connector** notifications. |
| **Supabase (`ycufxocevruavnwxfzvy`)** | Authoritative state store (`social_media` schema), atomic claiming (`SKIP LOCKED`), RLS, human-only approval RPCs. |

## Six Core Tables (`social_media` Schema)

1. `social_media.campaigns` — Reusable campaign templates & JSONB requirements.
2. `social_media.campaign_runs` — Run executions, immutable `campaign_snapshot`, `plan` JSONB, review columns, and inline B1/B4 claim/retry fields.
3. `social_media.posts` — Social deliverables (`facebook`/`instagram` captions & Cloudinary media JSONB), unique `(campaign_run_id, deliverable_key)`, inline B2/B3 claim/retry fields.
4. `social_media.newsletters` — Newsletter drafts (`content.sections`, `html_content`, `plain_text`, `media` JSONB), inline B5 claim/retry fields.
5. `social_media.employees` — Identity/metadata for **Harper (B1)**, **Lisa (B2, B3)**, and **Olivia (B4, B5)**.
6. `social_media.activity_logs` — Append-only audit, execution, immutable `previous_snapshot` revision history, and Gmail notification log.

Plus 1 read-only SQL view: `social_media.v_eligible_sources` (`WITH (security_invoker = true)`) over `public.events`, `public.businesses`, `public.offers` (non-expired), and `public.magazines` where `status = 'approved' AND is_published = true`.

## External Integrations & Restrictions

- **Cloudinary:** Uploads happen via Gemini's **Cloudinary MCP** integration. Verified `https://` references are stored directly in `posts.media` / `newsletters.media` and rendered by Hive.
- **Gmail:** Notifications happen via Gemini's **Gmail connector**. Requests and confirmed `provider_message_id` receipts are recorded in `activity_logs` with deterministic `idempotency_key`s.
- **Publishing & Sending:** Live Facebook/Instagram publishing and live newsletter sending are **disabled** in this milestone. Approved records display as **Approved — Ready for Distribution** and reserve `distribution` JSONB for future provider receipts.

## Scoped Authentication Boundary

- Human operators authenticate with Supabase Auth → `public.profiles` (`role IN ('super_admin','operations_manager','reviewer','viewer')`).
- Human approval RPCs are executed exclusively via `getSocialMediaUserClient()` (user JWT), never `service_role`.
- Gemini jobs call `/api/v1/division-b/*` using per-job SHA-256 hashed Bearer tokens configured in server environment variables (`DIVB_B1_TOKEN_HASH` … `DIVB_B5_TOKEN_HASH`).
- Unrestricted Supabase `service_role` bypasses RLS and must never be treated as least-privilege access or exposed to browsers.
