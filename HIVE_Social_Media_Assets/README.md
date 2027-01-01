# HIVE — Social Media / Dispatch Room asset expansion

Seven standalone page designs, supported by separate original artwork, transparent props, shared surfaces and optional frontend design tokens. This is an asset package, not a replacement for Hive's backend or existing application.

## Install
1. Merge the supplied `public/hive/` into the existing Next.js `public/hive/`. Existing shared brand/textures are carried over from the original Dispatch Room pack. Do not overwrite a newer customized version unintentionally.
2. Copy `src/social-media-assets.ts` and optionally adapt the scoped `src/social-media.css` into the existing frontend. Import the CSS once.
3. Open `asset-catalog.html` locally for a visual index. The seven `reference/` screenshots are composition guides only, never use them as backgrounds.
4. Assign the correct banner to each route via `style={{ '--hive-banner': 'url(' + socialAssets.headers.overview + ')' }}` (type as React.CSSProperties if necessary). Render the LIVE banner title/subtitle in HTML.

## Page mapping
| Page | Banner within public/hive/social-media/headers | Supporting artwork | Layout |
|---|---|---|---|
| Social Media overview | overview.webp | microphone; employee avatars | attention items, workflow, department tools, recent activity |
| Campaigns | campaigns.webp | campaign-folder | status-grouped campaign list and selected plan detail |
| Content Studio | content-studio.webp | sorting-tray | grouped queue, selected post edit/preview, evidence |
| Publishing calendar | calendar.webp | calendar | month/week grid and selected day detail |
| Newsletters | newsletters.webp | newsletter-envelope | issue preview, sections/audience/status, past editions |
| AI Team | ai-team.webp | team/harper, lisa, olivia and avatar images | three employee cards and work handoff |
| Activity Logs | activity-logs.webp | none required | filterable date-grouped log |
| Optional detail | review-detail.webp | sorting-tray | supporting banner for an existing detail route |

## Asset usage
- Banners: use as CSS backgrounds at about 120px high at desktop, center/cover; align HTML masthead to left. Images are recreated photographic matches, not exact pixel extractions. Crop may vary with viewport.
- Team headers: center/cover; adjust object-position if the object is clipped; dummy avatars depict fictional employees, not real people.
- Empty-state props are transparent PNGs. Give them about 72–100px displayed width. Render useful explanation and actions separately.
- Logos and textures are copied from the original pack, not newly designed.
- Demo photos are for development/mockups only. In production use existing Cloudinary/canonical record media; do not show dummy stock as live content.
- All headings, counts, dates, icons, text, buttons, calendar numbers and status labels must be live HTML, not rasterized UI. Use existing icon library (e.g. Lucide). Use existing app fonts if closer to the reference; CSS uses safe system substitutes.
- Keep social media as a collapsible sidebar department with individual routes, not an additional crowded tabs dashboard. Use separate layout per page. Preserve auth, permissions, existing routes, database, campaign workflow, review actions and agent assignment logic. No new table is required for the design. Do not infer Olivia's operational powers from mockup copy; use configured role.
- Do not enable live publishing: respect existing visibility-only calendar and publishing-disabled guardrails. Show actual empty, loading, error and success states, not invented records, counters or schedules.
- The reference screenshots contain synthetic examples. They are not authoritative data or records.
