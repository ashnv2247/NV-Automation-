# Division B — Workflow States & Human Approvals

Each entity has exactly **one authoritative `status` column**.

## Campaign Run (`social_media.campaign_runs.status`)

| From | To | Actor |
|---|---|---|
| `pending_planning` | `planning` | B1 (social) / B4 (newsletter) |
| `planning` | `pending_plan_review` | B1 / B4 (complete plan) |
| `planning` | `insufficient_content` | B1 / B4 (shortages present) |
| `planning` | `failed` | B1 / B4 (non-retryable or 3 attempts) |
| `insufficient_content` | `plan_needs_revision` | Human |
| `pending_plan_review` | `creating_content` | Human (`approved`) |
| `pending_plan_review` | `plan_needs_revision` | Human (`changes_requested`, feedback required) |
| `plan_needs_revision` | `planning` | B1 / B4 |
| `creating_content` | `pending_content_review` | B2 / B5 (all initialized deliverables ready) |
| `creating_content` | `failed` | B2 / B5 (exhausted retries) |
| `pending_content_review` | `completed` | Human (final deliverable approved) |
| `completed` | `pending_content_review` | Human (revision requested on deliverable) |
| `failed` | `pending_planning` / `plan_needs_revision` / `creating_content` | Human manual retry |
| Any non-terminal | `cancelled` | Human |

## Posts & Newsletters (`status`)

| From | To | Actor |
|---|---|---|
| `pending` | `preparing` | B2 (post) / B5 (newsletter) |
| `preparing` | `pending_review` | B2 / B3 / B5 |
| `preparing` | `failed` | B2 / B3 / B5 (non-retryable or 3 attempts) |
| `pending_review` | `approved` | Human (`approved_version = version`) |
| `pending_review` | `needs_revision` | Human (feedback required) |
| `needs_revision` | `preparing` | B3 (post) / B5 (newsletter) |
| `approved` | `needs_revision` | Human (clears `approved_version`) |
| `approved` | `published` | Reserved for confirmed external provider receipt (**disabled**) |
| `failed` | `pending` / `needs_revision` | Human retry |
| Any non-published | `cancelled` | Human (run cancellation) |

## Approval Invariants

- Authorized human roles: `reviewer`, `operations_manager`, `super_admin` (active in `public.profiles`).
- **Stale approval protection:** `review_campaign_plan`, `review_post`, and `review_newsletter` lock the row (`FOR UPDATE`) and reject mismatched `p_expected_plan_version` / `p_expected_version` with `409 Conflict`.
- **Fresh approval on revision:** Every B3/B5 revision writes an immutable `previous_snapshot` to `activity_logs`, increments `version`, clears `approved_version = NULL`, and returns status to `pending_review`.
- **No auto-publishing:** `approved` means **Approved — Ready for Distribution** only.
