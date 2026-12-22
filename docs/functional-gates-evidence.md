# Functional gates evidence

**Status: every gate PENDING. No production approval.**

| Gate | Status | Evidence / blocker |
| --- | --- | --- |
| ENG-01 | PENDING | Local `npm run lint`, `npm run typecheck`, `npm test` (6/6), and `npm run build` completed successfully on the source tree before PR commit; no production release commit exists yet. |
| ENG-02 | PENDING | Lockfile and Netlify runtime not verified in a C21 deployment. |
| ENG-03 | PENDING | Local browser smoke checks covered 320, 375, 768, 1024 and 1920px widths, navigation, programme filtering/detail and donation states; no horizontal overflow or browser console errors were observed. Exact repository logo is reused. Hosted/device review remains outstanding. |
| ENG-04 | PENDING | Migration is authored; it has not been applied or tested against Supabase. |
| FUN-01 | PENDING | CMS CRUD and review/publish UI are incomplete. |
| FUN-02 | PENDING | Enquiry persistence is implemented; live email and CMS review are unconfigured. |
| FUN-03 | PENDING | Server-side Paystack code exists; credentials and live transaction are unavailable. |
| FUN-04 | PENDING | Unit HMAC tests are local only; webhook, ledger replay and reconciliation are not integration-tested. |
| FUN-05 | PENDING | Static editorial examples/forms exist; events, story consent and database workflow need configuration. |
| FUN-06 | PENDING | Protected dashboard shell exists; CRUD, storage UI, role provisioning and templates are incomplete. |
| SEC-01 | PENDING | Migration is not applied or database-tested. `npm audit --audit-level=low` reported 0 vulnerabilities. No repository secret-scanning or coordinated code-review/CodeQL tool was available in this environment; a local credential-pattern scan found no matches. |
| SEC-02 | PENDING | Local validation is partial; distributed rate limiting and live Turnstile are not verified. |
| SEC-03 | PENDING | HMAC unit tests exist; Paystack test-mode replay and transaction reconciliation are unverified. |
| SEC-04 | PENDING | Policy and safeguarding text is draft; legal/owner review is required. |
| PERF-01 | PENDING | No Lighthouse or cross-device evidence collected. |
| OPS-01 | PENDING | Backup/restore rehearsal is not performed. |
| OPS-02 | PENDING | Netlify verification and hosted smoke tests are not performed. |
| OPS-03 | PENDING | Rollback rehearsal and owner sign-off are not performed. |

## Validation record

Environment: Linux coding worktree; Node.js v26.13.1; npm 11.20.0. The Netlify runtime is configured for Node.js 22, which was not available for this verification.
Tested implementation commit SHA: `9c4c32e8f8c62f686f5cfab2beee52b403513f4c`. The subsequent change to this evidence document records that verification; release testing must use the PR head and target environment.
Automated local command results: `npm run lint`, `npm run typecheck`, `npm test` (6 passed, 0 failed), `npm run build`, `npm audit --audit-level=low` (0 vulnerabilities), and `git diff --check` completed successfully. These checks do not promote any release gate.
Live Supabase, Turnstile, Paystack, Resend, Netlify, database/RLS integration tests, and production smoke tests were not run. No release gate is promoted; all remain PENDING.
