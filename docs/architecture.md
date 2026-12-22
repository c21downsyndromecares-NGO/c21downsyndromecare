# Architecture

## Application

- Next.js App Router, React and strict TypeScript; Tailwind CSS v4 is enabled through PostCSS.
- `app/` contains route segments, reusable UI, domain content data, server routes and integrations.
- Server Components render the content-first public pages. Client Components are limited to interactive navigation, programme filters and validated forms.
- `app/lib/supabase/server.ts` separates the session-bound anonymous client from a server-only service-role client.
- `supabase/migrations/` owns the C21 schema, RLS and transaction RPCs. Public programme, event, story and donation-tier pages read only published records from the C21 database.
- Netlify uses the Next.js runtime integration; `netlify.toml` pins Node 22 and the production build. The old CRA catch-all redirect was removed because it intercepted App Router paths.

## Data domains

The initial migration covers profiles, roles, pages and sections, media metadata, programs and enrolments, events and registrations, stories and consent, resources, donor records, donation tiers/plans, donations and ledger, subscriptions, volunteer applications, enquiries, webhook deduplication, email jobs and audit events.

Content examples in `app/lib/content.ts` are editable application data, not CMS-managed data. Supabase schema and least-privilege policies are present, but CMS CRUD, storage bucket setup, upload UI, auth onboarding, subscription lifecycle, event registration and review/publish UI still need completion.

## Payments and mail

One-time donation initialisation is server-side and first writes a pending donation to the C21 ledger; checkout is not started unless the ledger RPC succeeds. Raw Paystack webhook bodies are HMAC-SHA512 checked, successful references are re-verified with Paystack, and a service-role-only database RPC reconciles the pending amount, email and anonymity choice before committing the verified state, ledger entry, webhook fingerprint and receipt job. The receipt sender uses Resend with a reference-based idempotency key and the existing C21 logo. Monthly plan creation/cancellation and donor reconciliation screens are not enabled.

No NITAZ code, credentials, projects or deployment identities were accessed or reused. C21 must own separate Supabase, Paystack, Resend, Cloudflare and Netlify environments.
