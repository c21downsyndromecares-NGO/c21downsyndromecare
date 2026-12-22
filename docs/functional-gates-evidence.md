# Functional gates evidence

**Status: every gate PENDING. No production approval.**

| Gate | Status | Evidence / blocker |
| --- | --- | --- |
| ENG-01 | PENDING | Follow-up PR checks are recorded below; PR #1 baseline was merged. |
| ENG-02 | PENDING | Node 22/Netlify runtime and build not verified in a C21 deployment. |
| ENG-03 | PENDING | Existing local responsive smoke evidence is from PR #1; this follow-up has no hosted/browser accessibility review. |
| ENG-04 | PENDING | New migration `202612220002_c21_cms_media_settings.sql` is prepared but not applied or SQL/database-tested. Baseline application is also unknown. |
| FUN-01 | PENDING | Role-filtered CRUD, preview, safe archive and workflow UI implemented; remote admin roles, RLS actions and actual content lifecycle have not been integration-tested. |
| FUN-02 | PENDING | Public form persistence and durable confirmation-email jobs implemented in SQL/app; migration, Resend delivery and review operations unverified. |
| FUN-03 | PENDING | One-time and configured monthly Paystack checkout/reconciliation paths implemented; no test-mode provider credentials or transaction test available. |
| FUN-04 | PENDING | Raw webhook signature unit coverage exists; database replay/idempotency and subscription event/reconciliation tests were not run against Supabase/Paystack. |
| FUN-05 | PENDING | Dynamic published programmes, stories, events, resources, pages and homepage settings implemented; no records or CMS publishing flow were seeded/tested. |
| FUN-06 | PENDING | Admin modules include media, finance, consent, email jobs and audit views; roles are provisioned out of band and storage/RLS behavior remains unverified. |
| SEC-01 | PENDING | SQL policy/function review performed in repository only. Remote schema, grants, storage policies, migrations and RLS have not been inspected/applied; secret-scanning integration unavailable. |
| SEC-02 | PENDING | Local validation only; distributed rate limiting and live Turnstile remain unverified. |
| SEC-03 | PENDING | Signature unit test exists; no Paystack test-mode subscription/charge/replay/reconciliation exercise. |
| SEC-04 | PENDING | NDPA/NDPR/GDPR and safeguarding/legal policy review and C21 owner approval outstanding. |
| PERF-01 | PENDING | No current Lighthouse or hosted performance result. |
| OPS-01 | PENDING | No C21 database backup/restore rehearsal. |
| OPS-02 | PENDING | No C21 Netlify deployment verification or hosted smoke test. |
| OPS-03 | PENDING | No rollback rehearsal or owner production sign-off. |

## Follow-up local verification

Environment: Linux worktree, Node.js v26.13.1, npm 11.20.0. Netlify config targets Node.js 22; Node 22 was not available for this run.

Commands run against the follow-up source tree: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm audit --audit-level=low`, and `git diff --check`. Latest result: lint, typecheck, production build, and diff check passed; 10 unit tests passed; 1 opt-in Supabase RLS integration test was skipped because dedicated non-production credentials were absent; dependency audit reported 0 vulnerabilities. The local build used Node.js 26.13.1, not the configured Node.js 22 runtime.

Supabase CLI, `psql`, project reference, database URL, provider secrets and GitHub migration workflow were unavailable. The repository has no `.github/workflows` migration workflow; GitHub Actions secret-name access returned HTTP 403. No remote database query or migration apply was attempted. Project schema/history/data and whether baseline migration 001 has run are unknown.

No live Supabase, Storage, Turnstile, Paystack, Resend, Netlify, integration/RLS, subscription or production smoke test was run. No release gate is promoted; all remain PENDING.

## Media, email template and cancellation follow-up

Machine-readable ledger: `releases/c21-gate-ledger.json`. Local lint, typecheck, test (27 passed, 1 skipped) and build passed for the code in this change; this is code/test evidence only. Migration `202612220003` has not been applied, and no live Supabase, Storage, Paystack, Resend or staging check was run, so every gate stays PENDING at the release level.
