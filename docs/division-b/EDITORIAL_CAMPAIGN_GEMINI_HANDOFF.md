# B-Series Editorial Campaign Planner — Gemini Handoff

> **Note:** External Gemini scheduled tasks (B1–B5) cannot be modified from the Hive repository. Use this handoff to update Harper (B1) and Lisa (B2–B3) instructions without changing task IDs, schedules, or enabled states.

## 1. Backward-Compatible Campaign Requirements Contract (`social_media.campaigns.requirements`)

Legacy campaigns without `content_mode` MUST be treated as `individual`.

```json
{
  "content_mode": "mixed",
  "selection_mode": "automatic",
  "deliverables": [
    {
      "key": "family-guide",
      "format": "themed_guide",
      "quantity": 1,
      "theme": "New Year family activities",
      "template_id": "T03",
      "records_per_post": { "min": 3, "max": 6 },
      "selection_mode": "automatic"
    },
    {
      "key": "weekend-guide",
      "format": "weekend_planner",
      "quantity": 1,
      "theme": "First weekend of January",
      "template_id": "T04",
      "records_per_post": { "min": 2, "max": 6 }
    }
  ],
  "event_posts": 3,
  "business_posts": 2,
  "offer_posts": 1,
  "suburbs": ["Maroubra", "Malabar", "Matraville", "Little Bay"],
  "tone": "Warm and community-focused",
  "target_audience": "Young families",
  "allow_source_reuse": false,
  "creative_requirements": {
    "image_required": true,
    "carousel_allowed": true
  }
}
```

## 2. Content Format & Template Matrix

| Format (`format`) | Mode | Primary Sources | Template | Status |
|---|---|---|---|---|
| `individual` | individual | `event`, `business`, `offer` (1) | Dynamic | Active |
| `business_spotlight` | individual | `business` (1) | `T07` | Active |
| `magazine_promotion` | individual | `magazine` (1) | `T08` | Active |
| `themed_guide` | curated | `event`, `business`, `offer` (3–8) | `T03` | Active |
| `weekend_planner` | curated | `event` (2–6, verified Sat/Sun) | `T04` | Active |
| `local_offers` | curated | `offer` (2–6, valid expiry) | `T05` | Active |
| `featured_events` | curated | `event` (3–8, upcoming) | `T03` (adapted) | Active |
| `daily_planner` | curated | `event`, `business` (3–6) | Pending | **Do not auto-render until template approved** |

## 3. Harper (B1 — Planning) Updates

1. Check `campaign_snapshot.requirements.content_mode` (`individual` default if omitted).
2. If `curated` or `mixed`:
   - Read each entry in `deliverables[]`.
   - Fetch eligible published records (`status = 'approved' AND is_published = true` via `social_media.v_eligible_sources`).
   - Group multiple eligible records into each curated deliverable inside `plan.deliverables[]` using `source_references[]`.
   - Respect `selection_mode` (`automatic` | `manual` | `hybrid`). Never fabricate missing records — record shortfalls in `plan.shortages[]`.
   - For `weekend_planner`, verify actual Saturday/Sunday occurrences in `Australia/Sydney`.
   - For `local_offers`, exclude expired offers.
   - Ensure idempotent `deliverable_key` (`{key}` or `{key}-{index}`).

## 4. Lisa (B2–B3 — Production & Revisions) Updates

1. Treat each curated deliverable as **one `social_media.posts` row** with multiple items in `source_references[]` and one coordinated caption.
2. Invoke the assigned poster skill (`T03`, `T04`, `T05`, `T07`, `T08`), populate HTML template with verified source details & authentic NV logo, render PNG(s) at `1080×1440`.
3. For `daily_planner`, preserve the plan/caption and flag the post if no approved poster template exists — **never substitute raw photos or a mismatched template**.
4. For multi-page guides, upload ordered PNG pages via `@nv-media-upload` and store them inside `posts.media[]` with sequential `position: 1, 2, ...`.
5. Keep `posts.media[]` restricted to final branded posters (source photos remain in `source_references[]`).
6. Preserve versioned snapshots and mandatory human review before distribution. Live publishing remains **disabled**.
