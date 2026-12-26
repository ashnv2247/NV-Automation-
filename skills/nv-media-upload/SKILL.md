---
name: nv-media-upload
description: Standard Supabase Storage staging and automatic Cloudinary media ingestion contract for Neighbourhood Voice B-Series social media agents (B2-B9).
---

# `@nv-media-upload` — Social Media Poster Staging & Ingestion

Use this workflow whenever a B-Series agent (`B2`–`B9`) generates a poster PNG and needs it uploaded to permanent Cloudinary storage before B10 Independent QA.

## 1. Authorised Storage Bucket & Staging Path

- **Bucket:** `ops-media` (private Supabase Storage bucket)
- **Single-image path:**
  ```text
  social-media/staging/<record-id>/v<preparation-version>/poster.png
  ```
- **Multi-image path:**
  ```text
  social-media/staging/<record-id>/v<preparation-version>/poster-01.png
  social-media/staging/<record-id>/v<preparation-version>/poster-02.png
  ```
- **Rules:**
  - Always match `<record-id>` to `social_media_posts.id` and `<preparation-version>` to the post's current `preparation_version`.
  - Only `image/png`, `image/jpeg`, or `image/webp` up to `10 MB` are accepted.
  - Never upload executable, HTML, or SVG files into `ops-media`.
  - Never delete staged files yourself — the internal worker deletes them only after permanent Cloudinary persistence is verified.

## 2. Step-by-Step Submission Procedure

1. **Render & inspect locally:** Verify the PNG dimensions match your template spec and inspect visually for clipping or overflow.
2. **Upload to Supabase Storage (`ops-media`):**
   - Upload the PNG bytes to `social-media/staging/<record-id>/v<preparation-version>/poster.png` (use `contentType: "image/png"`, `upsert: true`).
   - Verify the upload call succeeded and the object exists in `ops-media`.
3. **Update `public.social_media_posts`:**
   - Keep `preparation_status = 'in_progress'` (do **not** set `pending_qa` directly when staging media).
   - Set `caption` (or `preparation_draft.caption`), `hashtags` (or `preparation_draft.hashtags`), `prepared_by = '<YOUR_AGENT_CODE>'`, `prepared_at = now()`.
   - Store `preparation_draft.media_staging`:
     ```json
     {
       "bucket": "ops-media",
       "objects": [
         {
           "path": "social-media/staging/<record-id>/v<preparation-version>/poster.png",
           "mime_type": "image/png",
           "width": 1080,
           "height": 1440
         }
       ],
       "preparation_version": 1,
       "status": "staged"
     }
     ```
4. **Trigger & Read-back Verification:**
   - Saving `media_staging.status = 'staged'` activates `trg_social_media_posts_stage_media` automatically.
   - Read back the row from `public.social_media_posts` and check:
     - `preparation_draft.media_staging.status`:
       - `'staged'` / `'processing'` → queued or uploading to Cloudinary
       - `'completed'` (and `media_urls` populated, `preparation_status = 'pending_qa'`) → ready for B10 Independent QA
       - `'failed'` → inspect `preparation_draft.media_staging.last_error`; staged PNG is preserved for retry.

## 3. Restrictions

- Do **not** request or store Cloudinary credentials.
- Do **not** call custom Hive API endpoints.
- Do **not** transition incomplete records (missing `media_urls`, `caption`, or `hashtags`) to `pending_qa`.
- Do **not** approve your own QA or modify unrelated records' storage paths.
