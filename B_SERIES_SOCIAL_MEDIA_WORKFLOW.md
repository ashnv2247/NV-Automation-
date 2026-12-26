# B-Series Social Media Automation Workflow (Hive)

Technical reference for the **B1–B11** Gemini social media automation agents and the Hive Human Review / Social Media workflow.

## 1. B-Series Agent Registry (`public.agents`)

All 11 agents are registered idempotently via `supabase/migrations/0015_b_series_social_media_infrastructure.sql` with `provider = 'Gemini'`, `workflow_code = 'B_SOCIAL'`, and `status = 'active'`.

| Agent Code | Agent Name | Responsibility | Permissions |
|---|---|---|---|
| `B1` | Social Media Planning & Coordination Agent | Identify poster opportunities from published NV content and insert `pending` plans | `events.read`, `businesses.read`, `offers.read`, `social.read`, `social.plan` |
| `B2` | Daily Community Planner Agent | Prepare daily event planner posters (`T01`) | `events.read`, `businesses.read`, `offers.read`, `media.read`, `media.upload`, `social.read`, `social.prepare` |
| `B3` | Budget Guide Agent | Prepare free/paid activity guide posters (`T02`) | same as B2 |
| `B4` | Themed Editorial Guide Agent | Prepare themed editorial posters (`T03`) | same as B2 |
| `B5` | Weekend Planner Agent | Prepare weekend activity guide posters (`T04`) | same as B2 |
| `B6` | Local Offers & Deals Agent | Prepare promotional offer posters (`T05`) | same as B2 |
| `B7` | Featured Event Agent | Prepare featured event spotlight posters (`T06`) | same as B2 |
| `B8` | Local Business Spotlight Agent | Prepare business spotlight posters (`T07`) | same as B2 |
| `B9` | Magazine Promotion Agent | Prepare magazine promotional posters (`T08`) | same as B2 |
| `B10` | Independent Social Media QA Agent | Independently verify poster quality & accuracy (95/100 threshold) | `events.read`, `businesses.read`, `offers.read`, `social.read`, `social.qa` |
| `B11` | Social Media Review Coordination Agent | Group QA-passed posts (`ready`) into `social_media` review batches | `events.read`, `social.read`, `social.coordinate` |

## 2. Database Tables & Columns

- **Reused Tables**: `public.agents`, `public.agent_credentials`, `public.events`, `public.businesses`, `public.offers`, `public.magazines`, `public.social_media_posts`, `public.review_batches`, `public.review_decisions`, `public.profiles`.
- **Extended `public.social_media_posts` Columns**:
  - `content_type` (`daily_planner`, `budget_guide`, `themed_guide`, `weekend_planner`, `local_offers`, `featured_event`, `business_spotlight`, `magazine_promotion`)
  - `content_date` (`date`, `Australia/Sydney` editorial date)
  - `assigned_agent` (`B1`–`B11`)
  - `source_records` (`jsonb`, default `'[]'::jsonb`)
  - `preparation_status` (`pending`, `in_progress`, `pending_qa`, `needs_revision`, `ready`, `failed`)
  - `preparation_draft` (`jsonb`)
  - `preparation_version` (`integer`, default `0`, `>= 0`)
  - `qa_score` (`integer`, `0..100`)
  - `qa_feedback` (`text`)
  - `created_by`, `updated_by`, `prepared_at`, `prepared_by`, `qa_completed_at`, `qa_completed_by`
- **Extended Constraints**:
  - `public.review_batches.batch_type`: `'daily_content' | 'magazine' | 'social_media'`
  - `public.review_decisions.content_type`: `'event' | 'business' | 'offer' | 'magazine' | 'social_media'`

## 3. Content Type & Template Mapping

| `content_type` | Display Name | Assigned Agent | Template ID |
|---|---|---|---|
| `daily_planner` | Daily Community Planner | `B2` | `T01` |
| `budget_guide` | Budget Guide | `B3` | `T02` |
| `themed_guide` | Themed Editorial Guide | `B4` | `T03` |
| `weekend_planner` | Weekend Planner | `B5` | `T04` |
| `local_offers` | Local Offers & Deals | `B6` | `T05` |
| `featured_event` | Featured Event | `B7` | `T06` |
| `business_spotlight` | Business Spotlight | `B8` | `T07` |
| `magazine_promotion` | Magazine Promotion | `B9` | `T08` |

## 4. State Transitions

- **Planning (`B1`)**: inserts row with `preparation_status = 'pending'`, `status = 'Pending Review'`, `preparation_version = 0`.
- **Preparation (`B2–B9`)**:
  - Claim atomically: `UPDATE ... SET preparation_status = 'in_progress' WHERE id = $1 AND preparation_status IN ('pending', 'needs_revision')`.
  - Submit for QA: increment `preparation_version`, set `preparation_status = 'pending_qa'`, store `preparation_draft`, `media_urls`, `caption`, `hashtags`, `prepared_at`, `prepared_by`, and clear `qa_completed_at` / `qa_completed_by`.
- **Independent QA (`B10`)**:
  - Poll: `SELECT * FROM public.social_media_posts WHERE preparation_status = 'pending_qa' AND status IN ('Pending Review', 'Needs Revision');`
  - Pass (`qa_score >= 95` and no critical defects): update with `WHERE preparation_version = $expected_version AND preparation_status = 'pending_qa'` -> `preparation_status = 'ready'`, `qa_completed_at`, `qa_completed_by = 'B10'`.
  - Fail: set `preparation_status = 'needs_revision'`, `qa_score`, `qa_feedback`.
- **Review Coordination (`B11`)**:
  - Poll: `SELECT * FROM public.social_media_posts WHERE preparation_status = 'ready' AND status = 'Pending Review' AND batch_id IS NULL;`
  - Create or reuse a `review_batches` row with `batch_type = 'social_media'` and assign `batch_id`.
- **Human Review (`/human-review` & `/social-media`)**:
  - **Approve**: requires `preparation_status = 'ready'` (or legacy `null`), sets `status = 'Approved'`, `reviewed_by`, `reviewed_at` (never triggers external publishing).
  - **Request Revision**: requires feedback, sets `status = 'Needs Revision'`, `preparation_status = 'needs_revision'`, increments `preparation_version`, clears `qa_completed_at` / `qa_completed_by`.
  - **Reject**: sets `status = 'Rejected'`, preserves record.
- **Publication Tracking (`/social-media` → Ready to Publish)**:
  - Authorised human records `published_url` (validated against Facebook/Instagram domain) -> sets `status = 'Published'` and `published_at`.

## 5. JSON Structures

### `source_records`
```json
[
  {
    "content_type": "event",
    "record_id": "<uuid>",
    "title": "Horizon Exhibition",
    "published_url": "https://www.neighbourhoodvoice.com.au/events/..."
  }
]
```

### `preparation_draft`
```json
{
  "headline": "3 Free Exhibitions. One Local Visit.",
  "template_id": "T03",
  "html_content": "<!DOCTYPE html>...",
  "poster_urls": ["https://res.cloudinary.com/.../poster.png"],
  "caption": "",
  "hashtags": ["#NeighbourhoodVoice"],
  "design_notes": "",
  "editorial_notes": "",
  "qa_findings": [],
  "rendered_at": null
}
```
