# CMS guide

## Current state

The database foundation and role-protected `/admin` entry point are implemented. An authenticated user must have a row in `admin_roles`; RLS policies distinguish content editing, review, safeguarding and finance access. Anonymous users can only read published content and enabled donation tiers. Donor records, transactions, ledger entries, consent, applications, enquiries, email jobs and audit logs are not public.

The dashboard intentionally does not claim to offer CRUD yet. With Supabase configured, public programme, event, story and donation-tier content comes only from published database records. Without a configured database, the three programme labels visible in the approved design sheet are presented only as unconfirmed labels; no stories, events or amounts are fabricated. Full CMS pages, upload management, workflow transitions, transactional admin UI and administrator provisioning remain release blockers.

## Before enabling a CMS

1. Apply the reviewed migration to a new C21 Supabase project.
2. Configure Storage with private upload and public-read rules appropriate to approved published media; enforce MIME/size limits and alt text in both UI and server.
3. Provision named C21 administrators out of band with the minimum role; never expose service-role keys in the browser.
4. Implement and test CRUD actions against the migration’s RLS policies; keep draft/review content private.
5. Require verified guardian/media consent before publishing any identifiable person’s story or image.
6. Test role boundaries with separate owner, editor, reviewer, finance and anonymous accounts.

The migration requires non-empty alt text for informative media. Mark media decorative explicitly rather than inventing alt text. Log administrative changes and review consent withdrawal before publication changes.
