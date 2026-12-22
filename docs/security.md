# Security and privacy controls

## Authentication and authorisation

- Admin routes/actions verify the current Supabase Auth user and a matching `admin_roles` row server-side. No client metadata or email domain is accepted as an admin role.
- Admin content mutations use an allowlisted module/table/field map, strict field validation and the user's RLS session. Finance, reviewer, safeguarding, and editor access are separated in both UI and SQL policies.
- Service-role credentials are read only by server-only code. Service-only security-definer RPCs verify `request.jwt.claim.role = service_role`; execute is revoked from `public`, `anon` and `authenticated`.
- The incremental migration replaces broad baseline content read policies with narrower role checks and explicitly grants safe publication reads to `anon`.

## Private information and consent

- Public roles cannot read donor identities, applications, consent details, webhook payload hashes, ledger entries, email jobs, or audit records.
- Public enrolment/forms request contact details and a message only; the UI instructs visitors not to include medical history or sensitive child details.
- Stories require active publication consent, and child-related stories/media additionally require guardian confirmation. Database triggers prevent publication without the record and automatically unpublish linked media/stories on withdrawal.
- Uploaded images use a private bucket, MIME allowlist plus byte-signature validation, 5 MB limit and mandatory alt text unless marked decorative. Storage read policies expose only active-consent published objects to anonymous users.

## Payments and communications

- Paystack signature verification uses the raw webhook body and constant-time HMAC-SHA512 comparison. Signed charge events are checked with Paystack's transaction verification endpoint; only matched, persisted payments are recorded in a transactional idempotent ledger function.
- Pending donations are recorded before checkout. Monthly plans are only presented when enabled in the C21 DB with a configured Paystack plan code. Subscription events and recurring charges are reconciled against C21 plan/subscription rows.
- Resend uses server-only credentials and idempotency keys. Email jobs are durable, attempt-limited and can be retried by an authorised finance/admin role.
- Browser payment return pages are informational and never mark a payment successful.

## Operational limitations

- In-memory rate limiting is process-local and not production distributed protection. Add an owner-approved shared/edge limiter before public launch.
- Supabase Storage policies, RLS and SQL functions in the new migration are authored but not applied or remotely tested. `tests/supabase-rls.integration.test.ts` is opt-in and was skipped without dedicated test credentials.
- Project reference, remote migration history, Supabase Auth settings, GitHub migration deployment, credentials and live integrations were not available for inspection. Do not apply a schema change until C21 verifies the target project/environment.
- Paystack recurring webhook payload formats, test-mode subscription activation/cancellation, replay, reconciliation and email retry need integration verification with test credentials. No real charge was made.
- NDPA 2023, NDPR guidance, GDPR where relevant, safeguarding, retention, donation privacy and consent text require qualified C21/legal review; no approvals are claimed.
