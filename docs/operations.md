# Operations and release procedures

## Environment separation

Create independent C21 development, staging and production credentials for Supabase, Turnstile, Paystack, Resend and Netlify. Keep `.env.local` out of git. Never place a service-role key, Paystack secret or Resend key in a `NEXT_PUBLIC_` variable. Use Paystack test credentials outside production and an independent database project for each environment.

## Supabase project and migrations

The repository has two versioned migrations: `202612220001_c21_initial_schema.sql` (merged baseline) and `202612220002_c21_cms_media_settings.sql` (new additive CMS/media/subscription changes). Their remote application state is **unknown**. During initial inspection, this coding environment did not expose a project reference, database URL, Supabase CLI, connection variables or database query integration; repository Actions secret-name access was denied. The migration workflow below is now configured but has not run. Do not interpret the owner's GitHub connection notice as proof that either migration ran.

The `.github/workflows/supabase-migrations.yml` workflow applies pending migrations on pushes to `main` that change `supabase/migrations/**`, and supports manual dispatch from `main`. It links to the project identified by the `SUPABASE_PROJECT_ID` GitHub Actions secret, using `SUPABASE_DB_PASSWORD` and `SUPABASE_ACCESS_TOKEN`. Configure these secrets only after confirming the target project and its environment. A successful workflow applies all pending migrations in that linked project; review migration files and confirm backup and rollback readiness before merging or manually dispatching.

Before applying either migration, the C21 project owner must:

1. Confirm the exact Supabase project reference and whether it is development/preview or production.
2. Inspect the database's migration history and current schema via the authorised Supabase dashboard/CLI. Compare existing tables, functions, policies and storage buckets against both migrations; do not reset or delete data.
3. Confirm no manual/automated GitHub integration will apply the migration unexpectedly on merge. The repository currently contains no `.github/workflows` migration workflow.
4. Review the SQL, create a verified backup for any populated database, and apply first only to an isolated development/preview database.
5. Regenerate and review TypeScript types from that exact schema, then run the integration/RLS suite using dedicated test accounts. Record exact project environment, migration versions and results.

Never put a database URL, service-role key or provider credential in a PR, workflow log or source file. If GitHub-connected schema deployment is enabled, migration files are production-impacting changes and require owner review before merge.

## Manual database backup and restore

1. Before a migration or release, an authorised operator creates a Supabase dashboard backup or uses Supabase’s documented `pg_dump` procedure for the project’s PostgreSQL version. Store the encrypted backup in the foundation-approved restricted location, record timestamp/project/retention and do not commit it.
2. Confirm the backup completed and that restoration credentials are available to the named operator. Do not paste connection strings into issue comments or PRs.
3. Restore only into a separate isolated C21 recovery project using Supabase’s documented restore procedure. Verify row counts and access policies without exporting donor/family information into this repository.
4. Record the operator, environment, backup id and restore result in the release record. Confirm retention/deletion against the approved data policy.

Supabase backup availability and retention depend on the selected plan and must be checked by the project owner.

## Netlify verification

1. Connect the repository and choose the intended branch; confirm Node 22, `npm ci`, `npm run build` and Next.js runtime detection.
2. Set the environment-specific variables from `.env.example` in Netlify’s protected environment UI. Review production scopes separately and never expose service secrets to deploy previews from untrusted branches.
3. Review deploy logs, response headers, route rendering, sitemap/robots, mobile layouts and browser console for the exact deploy-preview commit.
4. Run the PowerShell smoke tests below against the preview URL. Verify CSP and expected unavailable behavior in a no-secret staging preview.
5. Before production, record owner sign-off and gate evidence; this repository does not deploy automatically or approve production.

## PowerShell production smoke-test template

Run only after an owner-authorised deployment, against the selected environment:

```powershell
$BaseUrl = "https://<owner-approved-host>"
$Routes = @("/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/contact", "/privacy", "/terms", "/accessibility", "/safeguarding")
foreach ($Route in $Routes) {
  $Response = Invoke-WebRequest -Uri "$BaseUrl$Route" -Method Get
  if ($Response.StatusCode -ne 200) { throw "$Route returned $($Response.StatusCode)" }
}
$Headers = (Invoke-WebRequest -Uri "$BaseUrl/").Headers
if (-not $Headers.Contains("Content-Security-Policy")) { throw "CSP response header missing" }
if ((Invoke-WebRequest -Uri "$BaseUrl/admin" -Method Get).StatusCode -ne 200) { throw "Admin shell unavailable" }
```

Do not send test payments or submit real personal information during a smoke test. Use Paystack test mode and test records only. A payment status page is not proof of a verified payment.

## Payment configuration audit

Before enabling donations, confirm Paystack keys belong to the C21 environment, webhook URL uses HTTPS, server secret exists only in the protected server runtime, callback URL is C21-owned, currency and NGN/kobo conversion match, transaction verification is enabled, webhook delivery is monitored, and idempotency/replay and refund procedures are tested. Configure monthly plans only with C21 Paystack plan codes and verify initial subscriptions, recurring charge reconciliation, not-renew and disable events in test mode. Cancellation is currently via the donor's Paystack subscription email; verify this guidance and support process. Confirm Resend's sender/domain, idempotency behavior, receipt and application confirmation workflows.

The `/admin/donation-plans` UI can configure approved NGN amounts and provider plan codes after migrations are applied. No live payment, recurring invoice or cancellation test has been run.

## Rollback

1. Pause the release and record the affected deployment, commit SHA, environment and incident owner.
2. In Netlify, restore the last known-good deploy; do not merge or deploy unreviewed hotfixes.
3. If a schema change is involved, follow the reviewed backward-compatible database rollback/forward-fix plan. Do not restore a database backup over active data without explicit owner approval and impact review.
4. Rotate affected environment credentials in their provider consoles; never place the replacement values in git.
5. Verify public routes, admin access, donation state and webhook queues. Preserve audit evidence and notify the named C21 incident owner.

No live environment or rollback rehearsal has been performed for this change.
