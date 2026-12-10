# Muse External Agent Integration Guide (Simplified Canonical Architecture)

The NV Automation Platform is a **database-centric operational backbone** for Muse. Both humans and Muse operate on the exact same canonical PostgreSQL tables (`public.events` and `public.businesses`) and private Supabase Storage bucket (`ops-media`).

---

## 1. Canonical Tables & Fields

### `public.events`
- **Required**: `title`, `slug` (auto-generated via API), `starts_at` (ISO-8601 TIMESTAMPTZ)
- **Optional Content**: `description`, `category` (`family`, `food-and-drink`, `kids-and-family`, `market`, `music`, `trivia`, `arts-and-culture`, `community`, `sports-fitness`, `workshops`), `event_type`, `event_date`, `start_time`, `end_time`, `ends_at`, `timezone`, `venue`, `address`, `suburb`, `organizer`, `contact_information`, `ticket_url`, `is_free`, `ticket_price`, `booking_info`, `tags`, `source_url`, `image_url`, `image_path`
- **Workflow & Publication**: `status`, `review_notes`, `approved_at`, `approved_by`, `is_published`, `published_url`, `published_at`, `external_record_id`, `last_publish_error`

### `public.businesses`
- **Required**: `business_name`, `slug` (auto-generated via API)
- **Optional Content**: `description`, `business_category` (`eats`, `tradies`, `wellness`, `classes`, `property`, `charities`, `retail`, `professional-services`), `subcategory`, `address`, `suburb`, `phone`, `email`, `website_url`, `operating_hours`, `contact_name`, `facebook_url`, `instagram_url`, `linkedin_url`, `tags`, `source_url`, `image_url`, `image_path`
- **Workflow & Publication**: `status`, `review_notes`, `approved_at`, `approved_by`, `is_published`, `published_url`, `published_at`, `external_record_id`, `last_publish_error`

---

## 2. Three-Stage Workflow & Valid Transitions

- **Stage 1 (Screening)**: `pending_screening` → `accepted` or `rejected` (and `rejected` → `pending_screening` for reconsideration)
- **Stage 2 (Content Preparation)**: `accepted` → `preparing` → `ready_to_publish` (or returned to `accepted` / `rejected`)
- **Stage 3 (Website Publishing)**: Tracked independently via `is_published` (boolean), `published_url`, `published_at`, `external_record_id`. Rejecting an already-published record never clears `published_url`.

---

## 3. REST API Integration (`/api/v1/canonical`)

All requests require `Authorization: Bearer <agent_api_key>` (generated in `/agents`).

### Retrieve records by stage, status, or publication state
```bash
curl -H "Authorization: Bearer <agent_api_key>" \
  "http://localhost:3000/api/v1/canonical?type=event&stage=preparation&status=ready_to_publish&is_published=false"
```

### Create an event or business
```bash
curl -X POST -H "Authorization: Bearer <agent_api_key>" -H "Content-Type: application/json" \
  -d '{"type":"event","data":{"title":"Maroubra Beach Markets","category":"market","suburb":"Maroubra","starts_at":"2026-12-05T08:00:00+11:00","source_url":"https://www.randwick.nsw.gov.au"}}' \
  http://localhost:3000/api/v1/canonical
```

### Update a record or transition status
```bash
curl -X PATCH -H "Authorization: Bearer <agent_api_key>" -H "Content-Type: application/json" \
  -d '{"action":"update","type":"event","id":"<uuid>","patch":{"description":"Updated copy","status":"preparing"}}' \
  http://localhost:3000/api/v1/canonical
```

### Bulk transition
```bash
curl -X PATCH -H "Authorization: Bearer <agent_api_key>" -H "Content-Type: application/json" \
  -d '{"action":"bulk_transition","type":"event","ids":["<uuid1>","<uuid2>"],"target_status":"accepted","review_notes":"Screened by Muse"}' \
  http://localhost:3000/api/v1/canonical
```

### Upload an actual image (`ops-media` Supabase Storage bucket)
```bash
curl -X POST -H "Authorization: Bearer <agent_api_key>" \
  -F "type=event" -F "id=<uuid>" -F "file=@./poster.jpg" \
  http://localhost:3000/api/v1/canonical/upload
```

### Report publication outcome
```bash
curl -X PATCH -H "Authorization: Bearer <agent_api_key>" -H "Content-Type: application/json" \
  -d '{"action":"report_publication","type":"event","id":"<uuid>","success":true,"published_url":"https://www.neighbourhoodvoice.com.au/events/my-event","external_record_id":"nv-uuid"}' \
  http://localhost:3000/api/v1/canonical
```

---

## 4. Error Handling
- `401 MISSING_CREDENTIALS / INVALID_CREDENTIALS / REVOKED_CREDENTIALS`
- `403 INSUFFICIENT_PERMISSIONS`
- `400 VALIDATION_ERROR` (missing required fields, invalid URL, or invalid file type/size)
- `409 INVALID_STATE_TRANSITION` (for single updates; bulk updates return `updated_count` + `skipped[]` with per-record reasons)
