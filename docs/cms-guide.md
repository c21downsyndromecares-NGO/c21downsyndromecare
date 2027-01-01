# C21 CMS guide

## Current implementation

The responsive `/admin` dashboard uses Supabase Auth and verifies the signed-in user's `admin_roles` row on the server. Administrative reads and mutations use the session-bound anon client, so database RLS remains authoritative; the service-role client is used only by server-side payment/form/email operations.

The CMS routes support paginated, searchable listings for pages, page sections, programmes, stories, events, resources, site settings, media, donation tiers/plans, enrolments, registrations, volunteer applications, inquiries, donors, donations, subscriptions, consent, email jobs and audit history. Content editors can create/update and safely archive supported content; status fields support draft, review, publish, unpublish (draft), and archive. Private preview routes are role-checked and do not publish content. Application review supports status changes, including waitlist for programme enrolments. Donor/finance, safeguarding, review and content modules have separate role allowlists.

Administrator role provisioning is intentionally out of band. An authorised C21 operator must first create the Supabase Auth user and add one approved `admin_roles` row for the exact user ID. No public sign-up or self-service role elevation exists.

## Content and consent

- Public programme, event, story, resource and page queries return published records only. Empty collections show an explicit empty state.
- The homepage hero/mission/focus areas/FAQ and featured content are managed through the published `homepage` and `faqs` keys in `site_settings`; featured programmes, stories, events and resources are managed in their records.
- Stories cannot be published without an active `publication` consent record; child-related records also require guardian confirmation. Consent withdrawal automatically unpublishes linked stories and media.
- Never enter medical records, unnecessary child information, fictional testimonials, event details, programme availability or impact claims.

## Media

The private `c21-media` Storage bucket holds optimized WebP objects up to 5 MB each. After server-side role and strong-auth checks, uploads accept JPEG, PNG and WebP files up to 20 MB, validate their signatures, rotate from EXIF, remove metadata, convert to sRGB and create responsive variants without enlarging. Graphics and transparent images use lossless WebP. The server action body limit is 21 MB; hosting providers can impose a lower request limit. Editors receive size and low-resolution feedback and must supply meaningful alt text (or mark an image decorative). Active publication consent is required; child media requires guardian confirmation. Images are served through a consent-checked endpoint with `private, no-store` caching rather than one-year public caching. Existing assets remain usable at their original size until replaced. Direct Storage responses for new objects may be cached for up to 60 seconds; previously issued signed URLs retain their original expiry. The official C21 logo remains the existing static repository asset.

Owners, admins and editors can replace, archive/restore and permanently delete media from the media library. Publication is blocked in the UI, server action and database unless the asset is not archived, has alt text (or is decorative) and links an active `publication` consent (guardian-confirmed for child media). Replacing a file uploads the new object, repoints the record, returns the image to private (consent must be re-verified) and deletes the old Storage object. Deletion requires the image to be unpublished and unused by page sections or site settings; the Storage object is removed with the record. Failed object removals are surfaced and audited. Every media mutation is written to `audit_logs` (with non-PII details) through `record_admin_audit`; bulk media operations are not implemented.

## Donation and communication workflows

Finance roles can manage NGN one-time tiers and configure monthly plans. Monthly checkout is offered only for enabled monthly plans with a Paystack plan code; initial and recurring webhook payments are reconciled by server-only database functions. Monthly plan codes must be created in C21's Paystack environment and verified in test mode first. Recurring donors with a verified Supabase Auth email matching their donor record, and owner/admin/finance roles, can cancel via `POST /api/subscriptions/cancel` (or the Subscriptions admin view). The server fetches the Paystack email token, calls `POST /subscription/disable`, then records the cancellation idempotently via `finalize_subscription_cancellation` and queues one `subscription_cancellation` email job. A donor-facing page and donor sign-in provisioning are not implemented.

Public application forms store a durable, deduplicated email job. If Resend is configured, the route attempts delivery; failed/queued jobs can be retried from the finance/admin email-job view within the configured attempt limit. Owners and admins can edit the donation receipt, enrolment confirmation and volunteer acknowledgement templates at `/admin/email-templates`, with live preview. Templates are plain text; only whitelisted `{{placeholders}}` are substituted and everything is HTML-escaped. Edits are audited; missing or disabled templates fall back to built-in wording.

## Database setup

Migrations are versioned under `supabase/migrations/`:

1. `202612220001_c21_initial_schema.sql` — original baseline merged with PR #1; whether it has been applied to the connected project is **not verified**.
2. `202612220002_c21_cms_media_settings.sql` — additive site settings, featured-content fields, media consent/storage policies, publication enforcement, timestamps, admin read policies, form email queue, monthly-plan setup and subscription RPCs. It is **prepared but not applied**.
3. `202612220003_c21_media_templates_cancellation.sql` — additive media archival columns, `audit_logs.details`, `record_admin_audit`, `email_templates` (RLS: owner/admin write), and `finalize_subscription_cancellation`. **Not applied or database-tested.**
4. `202612220004_c21_section_cms.sql` — additive `cms_site_sections` (drafts), `cms_published_sections` (public copies), `cms_section_snapshots`, a wider `record_admin_audit` allow-list, and the `publish_cms_section`, `unpublish_cms_section` and `rollback_cms_section` functions. **Not applied or database-tested.**

`202701010001_media_derivatives.sql` adds the dimensions, byte counts and derivative paths used by new uploads and extends consent checks to the variants. Apply it before deploying this application version. Its consent predicates have been checked against an isolated PostgreSQL fixture; deployment, the full Supabase Storage/RLS integration and existing project schema remain **not verified**.

### Site sections (`/admin/sections`)

`app/lib/cms-sections.ts` is the typed registry and Zod schema set for header/nav, hero, content blocks, media galleries, CTAs, FAQs and footer across every public route; invalid stored content falls back to safe defaults. Owners, administrators and editors save drafts, reorder, publish, unpublish and restore snapshots; reviewers can view. Drafts are staff-only; publishing copies to `cms_published_sections` only when every referenced image is published with active publication consent (guardian-confirmed for children), checked in `app/lib/cms-section-service.ts` and again inside `publish_cms_section`. Rollback restores a draft and must be republished (consent re-checked). Each save, publish, block, rollback and reorder writes `audit_logs`. The editor shows a live preview at 375/768/1280 px. Public wiring currently covers the homepage hero text, footer and extra sections (content, gallery, CTA, FAQ) on each route; the header navigation section is editable and previewable but the interactive navigation component still uses built-in links. Image replacement happens by choosing a library asset in the slot; uploading new files stays in the media library. See `docs/media-audit.md` for the image manifest.

This workspace has no Supabase CLI, project reference, database credentials, environment variables, GitHub Actions deployment workflow, or database query tool. GitHub Actions secret-name access returned HTTP 403. Therefore the project's actual schema, migration history, data, auth configuration, Storage configuration and deployment integration could not be inspected. Do not apply or merge the migration until a C21 owner verifies the target project's reference/environment, checks existing schema and migration history, reviews the SQL, and confirms a development/preview database or explicitly approves the planned environment. Never reset a populated project.

## Tests and operations

`tests/supabase-rls.integration.test.ts` is an opt-in test against a dedicated non-production, non-admin account. Set `C21_RLS_TEST_URL`, `C21_RLS_TEST_ANON_KEY`, `C21_RLS_TEST_USER_EMAIL` and `C21_RLS_TEST_USER_PASSWORD` only in the isolated test environment. Do not use production donor/family accounts. The test was skipped here because no Supabase credentials are available.

The application database contract is checked into `app/lib/database.types.ts`. The Supabase CLI was unavailable, so types were not generated against the connected project. Regenerate and review types from the exact configured schema before claiming database type parity. See `docs/operations.md` for migration approval, backups, provider setup and rollback.

## Copy seeds and header navigation

- New section slots open in the editor pre-filled with approved starting copy (see `docs/copy-audit.md`). Nothing is published until an editor saves and publishes it; media and consent rules are unchanged.
- The interactive header reads `app/lib/nav-links.ts` (Home, About, Contact, Volunteer, Projects, Articles, FAQ, Donate), the same list as the `header_nav` default. Publishing a `site-header` section does not yet change the live header; see the parity note in `docs/copy-audit.md`.

## Standard footer and newsletter

The public footer keeps the required Explore and Get Involved links in place. Published footer links are retained as additional links, the CMS `tagline` remains editable, and the Stay Connected column includes the public newsletter opt-in. Newsletter delivery uses Resend's Contacts API only when the server has `RESEND_API_KEY` and `RESEND_AUDIENCE_ID`; it validates same-origin requests, email consent, a honeypot and a per-client rate limit. No database migration or newsletter subscriber table is used. Optional Tawk.to chat is loaded on public pages only after chat consent, with the public property and widget IDs configured as `NEXT_PUBLIC_TAWK_PROPERTY_ID` and `NEXT_PUBLIC_TAWK_WIDGET_ID`.

## Live content, revision history and restore

- Each slot in `/admin/sections` has a "Live now / built-in" panel showing exactly what the public route renders (published content, built-in fallback, or none).
- "Revision history" lists prior snapshots with timestamp, actor and a Live badge. "Restore as draft" updates the draft; "Restore and publish" runs the consent gate and rolls back if blocked. Every restore writes `audit_logs` (`section.restore`, `section.restore_blocked`).
- Requires migration `202612220005_c21_section_history.sql` (additive). Without it history falls back to snapshots without actors.
- Known parity gaps: the interactive header reads `app/lib/nav-links.ts` (a published `header_nav` section is not consumed); hero slots apply title and description only.
- Favicons are generated from `public/logo512.png` with `npm run favicons:generate` (output in `app/`).
