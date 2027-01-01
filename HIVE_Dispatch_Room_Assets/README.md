# HIVE — The Dispatch Room / Asset Pack

A production-oriented visual asset starter kit for the approved Hive redesign. The art direction is a tactile, analogue newsroom interpreted as a modern AI operations workspace.

## Quick setup
1. Extract the ZIP. Merge `public/hive/` into the existing Hive Next.js project's `public/` directory.
2. Copy `src/hive-theme.css` and `src/hive-assets.ts` into appropriate source directories. Import the CSS in your existing layout; wrap the relevant application shell in `hive-dispatch`.
3. Import the asset registry from your existing routes. Use browser-native image rendering or Next.js Image for inline previews. CSS backgrounds are suitable for decorative headers.
4. Open `asset-catalog.html` locally to inspect all individual assets; no server or build is required.
5. Compare each page against the original design boards in `reference/`. Build all text, counts, controls, charts, statuses, workflow lines, icons, and navigation as real HTML/CSS components, not as screenshot pixels.

## Page assets
Header assets are individual WebP images, ready for standard desktop banners. Home is a wide hero with dark left negative space. The other 12 headers are intentionally shallow panoramic crops (approx. 150–200 px tall at source); use at 105–145 CSS px with `background-size: cover` and tune object position if required. Do not upscale to full-height artwork.

| Page | Header | Design |
|---|---|---|
| Home | home.webp | Dispatch tray, stamp, indicator; live action on left |
| Website & Content | website-content.webp | Incoming/ready/published sorting rack; real workflow below |
| Events | events.webp | Pinned calendar & tickets; status-grouped visual records |
| Businesses | businesses.webp | Index cards; business listings |
| Offers | offers.webp | Promotional clippings; offers grouped by status |
| Magazines | magazines.webp | Print proofs & volumes; current issue + past issues |
| Human Review list | review-inbox.webp | Editor desk; daily batch list and progress |
| Review detail | review-detail.webp | Wire proof tray; preview, evidence, decision |
| Social Media | social-media.webp | Broadcasting equipment; campaign board and calendar |
| Outreach | outreach.webp | Correspondence archive; lead pipeline and follow-ups |
| AI Employees | ai-employees.webp | Assignment board; three department groups |
| Activity | activity.webp | Logbook; chronological records |
| Settings | settings.webp | Control panel; grouped settings |

### Shared material surfaces
Use the paper, charcoal metal, olive steel and amber enamel textures sparingly; they are decorative photo samples, not seamless tiles. Blend with solid colours and keep heavy textures out of forms and dense tables. The stylesheet includes a muted paper blend.

### Brand
`hive-mark.png` is a clean, transparent three-band geometric mark created for this pack based on the approved concept. Use the same mark on all screens; render HIVE as live type. `hive-favicon.png` is the small-size PNG version. The original generated logo concept is in reference; use the clean mark for implementation.

### Sprites & motion
Separate transparent PNGs: sorting tray, date stamp, amber indicator, manila folder. PNGs have natural transparency and padding; CSS transforms can animate them independently. No animated GIFs are required.
- Folder: transition between stages on real persisted workflow changes only; use `hive-slide-in`.
- Stamp: run once after confirmed server-side action, using `hive-stamp`.
- Amber lamp: show pulse only for a genuinely running agent, stop when completed.
- Progress bar: update based on actual batch progress.
- Keep motion short, optional, and disabled by reduced-motion preference.

### Real versus illustrative content
All photography in the pack is generated concept artwork. The assets in `demo/` are deliberately illustrative: generic coastal, market, café, cinema, library photos and four magazine-cover backgrounds. They do NOT represent verified events, real businesses, live records or actual magazine issues. Use them only in isolated development/demo data. In production, use actual verified content media from Cloudinary/Supabase and existing approved magazine files. Never publish these illustrative assets as evidence of a real event or named business.

### Interface behaviour
- Retain existing authentication, routes, permissions, database schema, statuses and A/B/C automation logic. Do not invent states to match a visual reference. Derive display labels from authoritative workflow state.
- Only show/enable publishing if independent QA and the existing human approval requirements are satisfied. A complete record is not automatically QA-approved.
- A-Series: Liam (A1/A4), Noah (A2/A5), Ethan (A3/A6/A7). Division C: Theo and Ollie. Load Division B identities from the actual configuration; don't invent names.
- The reference boards show illustrative data, inconsistent logos and some varying counts. Use the clean mark, consistent sidebar, real data and the design tokens across all routes. Artwork recreates the visual theme but is not a pixel-identical extraction of every board.
- Use large text and adequately sized controls (44 px). Maintain keyboard focus and responsive rows. Provide skeleton, empty, error and offline states; never display a fake zero while waiting for data.
- Use existing project font/icon packages. Suggested fonts in the CSS are Georgia, Inter and IBM Plex Mono; font binaries are not bundled. Use licensed installed fonts or existing system fallbacks.
- The stylesheet and asset registry are starter files, not a full app implementation.

## Contents
13 page headers, 4 textures, 4 transparent sprites, 2 clean branding PNGs, 10 illustrative demo photos/covers, 7 original reference boards, 1 generated logo concept, CSS starter, TypeScript asset registry, asset manifest and local HTML visual catalog.
