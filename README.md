# Chromosome 21 Down Syndrome Care Foundation

A Next.js App Router rebuild of the C21 public website, based on the supplied approved desktop/mobile design sheet. The prior Create React App source and image library remain under `src/` for reference; the active application is `app/`.

## Start locally

1. Use Node.js 22 and npm.
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env.local` and configure a dedicated **C21** Supabase project, Cloudflare Turnstile, Paystack test keys and Resend sender.
4. Start the site with `npm run dev`.
5. Use `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` for checks.

An unconfigured checkout, public form submission and CMS do not simulate success: these features require their provider configuration and applied migrations. No programme, event, story, donation tier, policy approval or impact statistic is seeded. Empty published collections show explicit empty states.

## Implemented routes

`/`, `/about`, `/programs`, `/programs/[slug]`, `/donate`, `/donate/success`, `/donate/verify`, `/stories`, `/stories/[slug]`, `/events`, `/events/[slug]`, `/resources`, `/get-involved`, `/volunteer`, `/partner`, `/contact`, `/faq`, `/privacy`, `/terms`, `/accessibility`, `/safeguarding`, `/admin`, `/search`.

## Brand and editorial safeguards

The existing horizontal logo is reused at `public/c21-logo.png` and `src/assets/logo/logo.PNG`. Its opaque pixel colours were read as blue `#2672B0` and gold `#E0D00C`. `app/globals.css` centralises these values; the visual sheet does not state numeric hex values. No beneficiary photographs or invented impact statistics are used. Privacy, terms and safeguarding copy is explicitly marked as requiring review.

See [architecture](docs/architecture.md), [CMS guide](docs/cms-guide.md), [security](docs/security.md), [operations](docs/operations.md), [release gates](docs/release-gates.md) and [functional evidence](docs/functional-gates-evidence.md).

## Release status

The `/admin` console includes role-filtered CRUD/workflows for editorial, intake, finance, consent, media and audit modules. Private media uploads require approval metadata before becoming readable. One-time and monthly Paystack code, subscription reconciliation, and durable Resend jobs are implemented but require C21 configuration and isolated integration tests.

This branch is **not approved for production**. Migrations are version-controlled but their application to the connected C21 project is **not verified**. The remote project reference, existing schema/migration history and migration deployment mechanism were not available to this workspace. Confirm the database target and history before applying anything; never reset a populated project. See [CMS guide](docs/cms-guide.md), [operations](docs/operations.md), [security](docs/security.md) and [functional evidence](docs/functional-gates-evidence.md). Legal content remains draft, release gates remain PENDING and no deployment is included.
