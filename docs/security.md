# Security and privacy

## Implemented controls

- Zod validates public form and donation inputs; amount bounds are whole NGN units and server conversion is to kobo.
- Turnstile challenge tokens are verified server-side. Mutating routes check same-origin requests, cap JSON content length and use an in-process request limiter.
- Paystack secrets, Supabase service role and Resend keys are server-only. Webhook signatures use constant-time comparison of HMAC-SHA512 over the raw body; invalid or missing signatures return 401.
- Signed successful payment events are reconciled via Paystack’s server-side transaction verification before a service-only, transactional database function writes donation/ledger rows and an idempotent receipt job.
- Database RLS is enabled across all data tables; public content is limited to published records. Admin roles separate content, safeguarding, review and finance access. CMS mutation audit triggers record table, action, actor and row id without copying record contents into the log.
- Response headers include CSP, HSTS, frame denial, MIME sniffing protection, referrer policy and a restrictive permissions policy.
- The forms avoid requesting medical records or sensitive child-related details. Public stories require a consent record before publication.

## Limitations requiring release work

- In-memory rate limiting is per process and is not an adequate production distributed control; configure a trusted edge/WAF or shared rate-limit store at Netlify.
- Turnstile, Paystack, Resend, Supabase, storage policies, auth email templates and administrator recovery have not been configured or live-tested.
- Monthly subscriptions, cancellation, reconciliation views, CMS actions and operational alerting are incomplete.
- Review SQL grants/policies and Paystack’s current signature/webhook documentation against C21’s chosen environment before applying or releasing.
- NDPA 2023, NDPR guidance, GDPR, child safeguarding, retention, donation privacy and consent documents are drafts for qualified legal and safeguarding review; no approval is claimed.
