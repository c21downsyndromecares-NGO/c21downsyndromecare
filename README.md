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

The header search button, `Ctrl`/`Cmd`+`K`, or `/` opens quick navigation and live results. Share a search using `/search?q=...`. Core routes remain searchable without CMS configuration; published pages, registered sections, programmes, stories, upcoming events, resources and published FAQ settings are included when available. Drafts and admin routes are excluded.

## Email routing

The public contact address defaults to `contact@c21downsyndromecare.org`. Set server-only `CONTACT_TO_EMAIL` or publish a `site_config` site setting with a `contactEmail` value to change the public address and contact-form notification recipient. Contact messages are saved before Resend notification is attempted; delivery failures are recorded as admin incidents and do not discard the saved enquiry.

Contact-form notifications use `contact@c21downsyndromecare.org` (or `RESEND_FROM_CONTACT`) and set the submitter as `Reply-To`. Automated messages use `info@c21downsyndromecare.org`, newsletters always use `newsletter@c21downsyndromecare.org`, and donation receipts use `donations@c21downsyndromecare.org`. Configure the latter three with `RESEND_FROM_INFO`, `RESEND_FROM_NEWSLETTER` and `RESEND_FROM_DONATIONS` respectively; these outbound streams omit `Reply-To`, include auto-generated headers, and carry a no-reply/contact footer. The legacy `C21_RECEIPT_FROM` remains an info-sender fallback. Verify all configured sender identities in Resend before enabling delivery.

The inbound Resend webhook forwards only messages addressed to `contact@c21downsyndromecare.org`. Outside the repository, configure Resend/inbound mail routing, Google Workspace or the domain mail provider to reject `info@`, `newsletter@` and `donations@` directly (SMTP `550 5.1.1`/no such recipient or the provider's equivalent) and do not create aliases, catch-alls, or forwarding rules for them. Rejected messages do not reach the webhook's auto-reply handler. Keep `contact@` routable to the monitored mailbox and configure verified-domain DNS (SPF, DKIM and DMARC) for the sender addresses in Resend.

Inbound Resend `email.received` webhooks use `/api/webhooks/resend-inbound`. Configure server-only `RESEND_WEBHOOK_SECRET`, `RESEND_API_KEY`, and `INBOUND_FORWARD_TO` (comma-separated Gmail destinations). Messages whose webhook `to` or `received_for` contains `contact@c21downsyndromecare.org` are forwarded; messages to `info@`, `newsletter@`, or `donations@` without `contact@` may receive an automated unmonitored-mailbox notice after checking the sender and headers for loop signals, if delivered to the webhook. These notices set `Reply-To` to the monitored contact address. Other recipients are dropped. Auto-replies use Resend idempotency to limit notices to one per normalized sender per UTC calendar day, not a rolling 24-hour window; messages around midnight can receive notices close together. Configure the receiving domain and the webhook in Resend, and authorize each of those three sending addresses. The contact forward uses `RESEND_FROM_CONTACT` and retains the original sender as reply-to; attachments are not forwarded.

## Brand and editorial safeguards

The existing horizontal logo is reused at `public/c21-logo.png` and `src/assets/logo/logo.PNG`. Its opaque pixel colours were read as blue `#2672B0` and gold `#E0D00C`. `app/globals.css` centralises these values; the visual sheet does not state numeric hex values. No beneficiary photographs or invented impact statistics are used. Privacy, terms and safeguarding copy is explicitly marked as requiring review.

See [architecture](docs/architecture.md), [CMS guide](docs/cms-guide.md), [security](docs/security.md), [operations](docs/operations.md), [release gates](docs/release-gates.md) and [functional evidence](docs/functional-gates-evidence.md).

## Release status

The `/admin` console includes role-filtered CRUD/workflows for editorial, intake, finance, consent, media and audit modules. Private media uploads require approval metadata before becoming readable. One-time and monthly Paystack code, subscription reconciliation, and durable Resend jobs are implemented but require C21 configuration and isolated integration tests (see **Donations & Paystack** below).

This branch is **not approved for production**. Migrations are version-controlled but their application to the connected C21 project is **not verified**. The remote project reference, existing schema/migration history and migration deployment mechanism were not available to this workspace. Confirm the database target and history before applying anything; never reset a populated project. See [CMS guide](docs/cms-guide.md), [operations](docs/operations.md), [security](docs/security.md) and [functional evidence](docs/functional-gates-evidence.md). Legal content remains draft, release gates remain PENDING and no deployment is included.

## Donations & Paystack

Donors can give once or monthly, from any country, in every currency listed in `PAYSTACK_SUPPORTED_CURRENCIES`.

| Variable | Purpose |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | Server-only. Initialises, verifies and reconciles payments, creates plans and verifies webhook signatures. |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Public key. When set, checkout opens in the `@paystack/inline-js` popup and falls back to the hosted `authorization_url` if the popup cannot load. |
| `PAYSTACK_SUPPORTED_CURRENCIES` | Comma-separated currencies enabled on the Paystack account (`NGN`, `USD`, `GHS`, `KES`, `ZAR`, `XOF`; `NGN,USD` when unset). A value without `USD` hides the $ USD button. Only enable currencies Paystack has activated for your business. |

**Paystack Dashboard setup**

1. Settings → Preferences → Payment channels: enable **International Payments** (so any Visa, Mastercard or Verve card works; the issuing bank converts the currency), **Apple Pay** and **Google Pay**.
2. **Channels:** by default `/donate` sends no `channels` to Paystack, so its checkout offers every channel active on the account (transfer, bank, USSD, OPay, Zap, card) and "No active channel" errors cannot come from our request. Set `PAYSTACK_RESTRICT_CHANNELS=true` to send the restricted subset described next. **Monthly giving** is disabled unless an exact, verified plan is configured as described below. When restricted, wallets are **off by default** so checkout never fails before Paystack activates them. Once active on your account, set `PAYSTACK_ENABLED_CHANNELS=card,apple_pay,google_pay` (or `PAYSTACK_ENABLE_APPLE_PAY=true` / `PAYSTACK_ENABLE_GOOGLE_PAY=true`); `card` is always included and the Donate page only shows enabled wallets. Admin → Donations shows which channels are on. Bank transfer, USSD, bank and QR are enabled the same way (`bank_transfer`, `ussd`, `bank`, `qr`) and appear as one "Bank, transfer or USSD" button for one-time naira gifts; the donor chooses on Paystack's checkout. **Currencies:** `/donate` offers only the currencies in `PAYSTACK_SUPPORTED_CURRENCIES` (₦ Naira, plus $ US dollar once Paystack approves USD), and the Amount label matches the selected currency. Donors from the UK, Europe or anywhere else pay with an international card and their issuing bank converts; we never store or apply FX rates, and the receipt shows the exact charge currency. Initialisation failures are logged as `[donate:paystack]` (HTTP status and Paystack message only). Apple Pay: verify the production domain under Settings → Preferences → Apple Pay. Wallets apply to one-time gifts only; Paystack subscriptions need a reusable card authorisation, so monthly gifts send `channels: ["card"]`.

   **Recurring plan setup:** Monthly giving is disabled unless `PAYSTACK_RECURRING_ENABLED=true` and `PAYSTACK_RECURRING_PLANS` contains a verified plan for the exact currency and amount, in the form `NGN:monthly:500000:PLN_verifiedcode` (comma-separated; amounts are minor units). Verify each plan's code, currency, amount, monthly interval and card support with the correct Paystack account for that environment, and create a matching **enabled** `donation_plans` row with the same code, currency, amount and interval. The allowlist is server-only; only supported amounts are sent to the form. Mismatches and unconfigured amounts fail closed, and no plans are created automatically. Repeat setup separately for staging and production. Donors can continue to make one-time gifts at other amounts.
3. Settings → API Keys & Webhooks: set the webhook URL to `https://<your domain>/api/webhooks/paystack` (the legacy `/api/paystack/webhook` path still works). Requests are rejected with `401` unless the `x-paystack-signature` HMAC-SHA512 matches the raw body.

**Lifecycle.** A `pending` row (reference, minor-unit amount, currency, frequency, channel, donor details, anonymity) is written before Paystack is called. `/donate/success` and the webhook both confirm a donation only after `GET /transaction/verify/:reference` returns `success` with the stored amount and currency; confirmed rows are stored with status `verified` and shown as "confirmed" in Admin. Monthly gifts resolve or create a Paystack plan cached by `(currency, amount, interval)`; `subscription.create`, `charge.success` (initial and renewal), `invoice.payment_failed`, `subscription.not_renew` and `subscription.disable` are applied idempotently. Donors manage or cancel a monthly gift through a signed `/donate/manage?token=…` link that opens Paystack's hosted subscription page. Admin → Donations & Settings lists donations and monthly subscriptions. Apply `supabase/migrations/202612230005_c21_donate_multicurrency.sql` (and later donation migrations, including `202612240002_allow_bank_donation_channel.sql` for the bank option) before deploying.

## Cloudflare Turnstile

All public forms that write data (`/donate`, contact, enquiry and volunteer forms) use the existing Turnstile widget through `app/components/TurnstileField.tsx`.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Public widget key: `0x4AAAAAAG_UCxnMDw0CocC6`. Set at build time. |
| `TURNSTILE_SECRET_KEY` | Server-only Siteverify secret from the Cloudflare dashboard. Never commit it. |
| `TURNSTILE_ALLOWED_HOSTNAMES` | Optional extra hostnames (comma-separated), e.g. preview deployments. |

- The widget renders explicitly, follows the site light/dark theme, and is reset automatically after every submission, expiry, timeout or error because tokens are single-use. Form values are kept.
- `app/lib/turnstile.ts` posts the token to `https://challenges.cloudflare.com/turnstile/v0/siteverify` and checks `success`, `hostname` (site URL host plus `TURNSTILE_ALLOWED_HOSTNAMES`) and `action` (`donate` or `form`). A missing secret returns an explicit "not configured" error instead of a generic failure; verification always fails closed.
- Add every production and testing hostname to the widget's hostname list in Cloudflare.

## Donation ledger readiness

If checkout answers "The C21 donation ledger is not ready. No payment was started.", the donor sees only that plain message; the cause is logged on the server with the prefix `[donate:ledger]` as JSON (`stage`, `kind` of `env`, `schema`, `permission`, `auth`, `transient` or `unknown`, PostgREST/Postgres `code`, the affected table/column/function, any missing env var names, and a fix hint). Secret values, SQL and donor details are never logged.

**Admin → Donations** and **Subscriptions** show a readiness banner: whether `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `PAYSTACK_SECRET_KEY` are configured, whether the donation tables/columns are reachable with the service role, and the pending migration (`supabase/migrations/202612230005_c21_donate_multicurrency.sql`) when schema objects are missing. The banner also probes the `prepare_donation_intent` RPC (write-free, with invalid arguments). If it reports "service role required" or the function is missing, apply `supabase/migrations/202612240001_fix_prepare_donation_intent_rpc.sql`: older RPCs checked the legacy `request.jwt.claim.role` setting, which current PostgREST no longer sets, so they rejected the service role even though the tables existed. The migration adds `c21_is_service_role()`, re-creates the RPC and reloads the PostgREST schema cache.

**Before live checkout:** apply every file in `supabase/migrations/` in order (pushes to `main` run `.github/workflows/supabase-migrations.yml`; confirm the run succeeded), including `202612230005`, `202612240001` and `202612240002`. Set `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (same project) and `PAYSTACK_SECRET_KEY` in the host (Netlify: Site configuration → Environment variables), then redeploy. The admin probe does not exercise each payment method, so also test Card and Other payment options with Paystack test keys.
