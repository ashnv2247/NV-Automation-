# Neighbourhood Voice Website Integration Contract

This document captures the verified technical architecture of the existing **Neighbourhood Voice (`nv/`)** website repository and defines the integration contract for **W04B (`MUSE-W04B`)**.

## 1. Confirmed Neighbourhood Voice Technology Stack

Inspected from `nv/package.json` and `nv/supabase/schema.sql`:

- **Framework**: Next.js 16.2.6 (App Router), React 19, TypeScript.
- **Database & Auth**: Supabase (PostgreSQL + Supabase Auth + RLS).
- **Media Storage**: Cloudinary via `nv/app/admin/upload/route.ts` (requires `requireAdmin()`).
- **Email**: Resend.

## 2. Existing Creation & Update Procedures in `nv/`

- `nv/` **does not currently expose a machine-authenticated REST API** for creating or updating `events`, `businesses`, or `deals`.
  - `/api/submit-event` and `/api/submit-deal` only send notification emails to the admin contact address.
  - Admin mutations are implemented as Next.js Server Actions in `nv/app/admin/actions.ts` (`saveEvent`, `updateEventStatus`, `saveBusiness`, `updateBusinessStatus`, `saveDeal`), guarded by `requireAdmin()` (`public.users.role = 'admin'`).
- **Therefore**, live production publishing requires either:
  1. Adding a dedicated, token-authenticated Admin/Integration API to `nv/` (recommended), **or**
  2. Authorizing `MUSE-W04B` to execute the documented admin workflow externally.
- Until live credentials and an authorized NV endpoint are provisioned, W04B is verified against the **Development Destination Simulator** (`src/modules/publishing/simulator.ts`).

## 3. Verified Database Schema & Field Mappings

### Events (`public.events` in `nv/supabase/schema.sql`)

| Ops Platform (`event_revisions`) | NV `public.events` Column | Notes |
| --- | --- | --- |
| `title` | `name` | Required |
| `slug` | `slug` | Required, unique |
| `category_slug` | `event_category_id` | Resolve UUID via `public.event_categories.slug` |
| `locality` | `suburb` / `suburb_id` | Resolve UUID via `public.suburbs` |
| `full_description` | `description` | Optional |
| `venue_name` | `venue_name` | Optional |
| `address_line` | `venue_address` | Optional |
| `starts_at` | `start_at` | ISO 8601 TIMESTAMPTZ |
| `ends_at` | `end_at` | Must satisfy `end_at >= start_at` |
| `organizer_name` | `organiser_name` | Optional |
| `tags` | `tags` | `text[]` |
| `registration_url` | `website_url` | Optional |
| `ticket_price` | `ticket_price_info` | Formatted string in NV |
| `booking_info` | `how_to_book` | Optional |
| — | `status` | `'draft' \| 'published' \| 'archived'` |

### Businesses (`public.businesses` in `nv/supabase/schema.sql`)

| Ops Platform (`business_revisions`) | NV `public.businesses` Column | Notes |
| --- | --- | --- |
| `business_name` | `business_name` | Required |
| `slug` | `slug` | Required, unique |
| `category_slug` | `business_category_id` | Required FK (`public.business_categories`) |
| `subcategory_slug` | `business_subcategory_id` | Optional FK |
| `locality` | `suburb_id` | Optional FK (`public.suburbs`) |
| `public_contact_name` | `contact_name` | Optional |
| `public_phone` | `mobile` | Optional |
| `public_email` | `email` | Optional |
| `official_website` | `website_url` | Optional |
| `facebook_url` / `instagram_url` / `linkedin_url` | `facebook_url` / `instagram_url` / `linkedin_url` | Optional |
| `address_line_1` / `address_line_2` | `address_line_1` / `address_line_2` | Optional |
| `full_description` | `description` | Optional |
| — | `status` | `'draft' \| 'published' \| 'archived'` |

### Offers (`public.deals` in `nv/supabase/schema.sql`)

| Ops Platform (`offer_revisions`) | NV `public.deals` Column | Notes |
| --- | --- | --- |
| `dependencies.business.external_record_id` | `business_id` | **Required FK (`public.businesses.id`)** |
| `title` | `title` | Required |
| `slug` | `slug` | Required, unique |
| `offer_type_slug` | `deal_type_id` | FK (`public.deal_types`) |
| `short_description` | `short_description` | Optional |
| `full_description` | `description` | Optional |
| `short_description ?? title` | `offer_text` | Required in NV |
| `promo_code` | `coupon_code` | Optional |
| `starts_at` | `start_at` | TIMESTAMPTZ |
| `expires_at` | `expires_at` | Must satisfy `expires_at >= start_at` |
| `redemption_url` | `website_url` | Optional |
| — | `status` | `'draft' \| 'published' \| 'expired' \| 'archived'` |
