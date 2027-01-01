# Architecture

## Application and environment

- Next.js App Router, React, strict TypeScript and Tailwind CSS v4. Server Components render public content; client components handle navigation, forms and admin interactions.
- The session-bound Supabase SSR client uses the public anon key and request cookies. Admin actions use this client and rely on RLS. A separate server-only service-role client is limited to server-side donation, form, webhook and email processing.
- `app/lib/database.types.ts` describes the repository's application schema contract. It has not been generated against the connected C21 Supabase project because the project reference, credentials, Supabase CLI and DB connection are unavailable in this workspace.
- Netlify compatibility is configured for Node 22. No Netlify deployment workflow is present in `.github/workflows`; deployment behavior of the Supabase GitHub connection is unknown.
- The website continues to use the exact repository C21 logo and approved official blue `#2672B0` / gold `#E0D00C` tokens.

## Database and migrations

`supabase/migrations/202612220001_c21_initial_schema.sql` is the merged baseline migration. `supabase/migrations/202612220002_c21_cms_media_settings.sql` is a non-destructive incremental migration for site settings, featured content, timestamps, stricter role-specific reads, media publication/storage policies, publication-consent enforcement, durable form email jobs, monthly plans and subscription reconciliation functions.

The repository contains no other migration files. Neither baseline nor incremental migration application to the connected C21 project was verified. Its current schema, migration history, data, project reference and environment are unknown. The incremental migration must remain pending until an owner checks the actual project and migration history. It contains no seed records and no table drop, truncate or database reset.

## Database domains

The baseline defines profiles, admin roles, CMS pages/sections, media metadata, programmes/enrolments, events/registrations, stories, resources, donors, donation tiers/plans, donations/ledger, subscriptions, volunteer applications, inquiries, consent, webhook events, email jobs and audit logs. The incremental migration adds `site_settings` and additional metadata/constraints/functions to these existing domains.

RLS is enabled across baseline public tables. Public content reads are limited to published records; private donor, application, consent and financial data is role-gated. The incremental migration narrows admin reads by role and gives anonymous/authenticated users only publication-safe settings/media/plan access. `has_c21_role` reads `admin_roles`, never user-editable auth metadata. Service-only functions check the JWT database role and have public/anon/authenticated execution revoked.

## CMS and dynamic content

`/admin` has server-authenticated, role-filtered modules for editorial CRUD, workflow reviews, finance read/management, safeguarding consent and audit records. Content records have preview routes. Page sections are independently editable; homepage text/focus/FAQ data lives in published JSON site settings, while featured content is flagged on programme/story/event/resource records. Forms validate against module-specific field allowlists, and DB RLS/consent triggers remain the final boundary.

Media uploads use a private Storage bucket and server-side file/signature limits. New uploads are normalized and converted to responsive WebP variants on the server. A database guard requires active consent before media/story publication and unpublishes linked items on withdrawal. Media is served through a consent-checked, private no-store endpoint; older assets remain available without resizing.

## Donations and email

One-time and recurring monthly donation initialisation is server-side. Monthly amounts and plan codes are loaded from enabled C21 plan rows, and donation references are recorded as pending before Paystack checkout. Signed raw webhook payloads are checked, charge events are verified with Paystack, and transaction/subscription reconciliation uses service-only SQL functions. Ledger writes, webhook fingerprints and receipt jobs are transactional/idempotent. Browser redirects do not mark donations paid.

Public contact, volunteer, enrolment and event requests are validated, Turnstile-protected and persisted through a service-only RPC. The incremental migration queues deduplicated confirmation jobs. Resend delivery is attempted server-side and retry is available from the protected email job UI. Live provider behavior is unverified.

## Remaining deployment boundary

No Supabase, Turnstile, Paystack, Resend or Netlify configuration was available in this environment. No migration was applied, no remote database was queried, and no deployment was made. NITAZ code, credentials, project IDs and deployment identities were not used. Production activation requires owner-approved environment setup, migration review/application, isolated RLS/integration tests, legal/safeguarding review and release-gate evidence.
