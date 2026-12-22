# C21 repository instructions

- The active application is Next.js App Router in `app/`; legacy CRA files in `src/` are retained as reference and are not the deployed UI.
- Use TypeScript, Server Components by default, and small client components only for interaction. Keep credentials in server-only environment variables.
- Reuse the existing C21 logo from `public/c21-logo.png` or `app/components/Brand.tsx`. Brand blue and gold are centralised in `app/globals.css` and `app/lib/branding.ts`; do not invent palette replacements.
- Do not invent programmes, impact figures, events, beneficiary stories, legal approvals or guardian permission. Mark policy drafts and unavailable service integrations accurately.
- Do not collect medical records or unnecessary child-related information. Require appropriate documented consent before publishing identifiable stories or images.
- Preserve RLS, server-side Paystack/Turnstile verification, webhook signature checks and idempotent database writes. Never expose Supabase service role, Paystack secret or Resend token.
- Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` for relevant changes. Keep all release gates PENDING until evidence exists for the exact commit and environment.
