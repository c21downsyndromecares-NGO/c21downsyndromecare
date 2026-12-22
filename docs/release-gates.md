# Release gates

All gates begin **PENDING**. A gate can change only when its owner records evidence for the exact commit and target environment in `functional-gates-evidence.md`. A local build is not live-service or production evidence. No gate currently authorises deployment.

| Gate | Required evidence |
| --- | --- |
| ENG-01 | Next.js/TypeScript build and route inventory on release commit |
| ENG-02 | Dependency lock and supported Node/Netlify runtime verified |
| ENG-03 | C21 brand asset, responsive UI and keyboard/accessibility evidence |
| ENG-04 | Supabase migration and RLS role matrix tested in isolated C21 staging |
| FUN-01 | CMS pages/sections CRUD, review and publish lifecycle |
| FUN-02 | Program catalogue, enrolment review and confirmation email |
| FUN-03 | Donation tiers, NGN validation, Paystack initialisation and receipts |
| FUN-04 | Webhook signature, replay, reconciliation and refund handling |
| FUN-05 | Events, registrations, stories/consent, resources and public forms |
| FUN-06 | Admin CMS, media, roles and audit workflow |
| SEC-01 | Threat model, RLS abuse tests, secrets scan and dependency review |
| SEC-02 | Turnstile, rate-limit, CSP, CSRF and input-validation tests |
| SEC-03 | Donation signature tampering, replay and ledger consistency tests |
| SEC-04 | Privacy, consent, retention, safeguarding and legal owner review |
| PERF-01 | Lighthouse/Core Web Vitals and 320px–1440px+ layout evidence |
| OPS-01 | Backup restore rehearsal, secrets/environment separation and monitoring |
| OPS-02 | Netlify deploy-preview/prod configuration and smoke-test evidence |
| OPS-03 | Rollback rehearsal, incident contacts and owner release sign-off |

## Release governance

Maintain separate development, staging and production C21 service projects and credentials. A production release requires all applicable gates to be evidenced, a manual database backup/restore point, successful staging smoke tests, an independent owner review and explicit C21 owner sign-off. This project makes no production approval.
