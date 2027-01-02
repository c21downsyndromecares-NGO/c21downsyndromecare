import { notFound } from "next/navigation";
import type { CheckOutcome, HealthReport } from "@/lib/sitewide-health";
import { aggregateStatus } from "@/lib/sitewide-health";

export const dynamic = "force-dynamic";

const ok: CheckOutcome = { status: "healthy", summary: "Working.", actionHint: "No action needed." };
const labels: [string, string][] = [["supabase", "Database & Auth (Supabase)"], ["ledger", "Donation ledger"], ["paystack", "Paystack payments"], ["turnstile", "Spam protection (Turnstile)"], ["resend", "Transactional email (Resend)"], ["newsletter", "Newsletter & Subscriber System"], ["routes", "Public pages"]];
const overrides: Record<string, Record<string, CheckOutcome>> = {
  degraded: { newsletter: { status: "degraded", summary: "Signups are saved, but welcome emails and admin outreach cannot be sent: Resend key or sender address is missing.", actionHint: "Set RESEND_API_KEY and verify RESEND_FROM_NEWSLETTER in Resend." }, resend: { status: "degraded", summary: "The Resend API key is set but no sender address is configured.", actionHint: "Verify the contact, info, newsletter and donations sender identities in Resend." } },
  critical: {
    ledger: { status: "critical", summary: "The donation ledger is not ready.", actionHint: "Donation ledger table/env not ready — donations are paused." },
    resend: { status: "degraded", summary: "The Resend API key is set but no sender address is configured.", actionHint: "Set a verified sender address for receipts." },
  },
};

// Static fixture for Playwright screenshots and layout checks; 404 unless the server runs with E2E_ADMIN_FIXTURE=1.
export function GET(request: Request) {
  if (process.env.E2E_ADMIN_FIXTURE !== "1") notFound();
  const state = new URL(request.url).searchParams.get("state") ?? "healthy";
  const checks = labels.map(([id, label], index) => ({ id, label, ...(overrides[state]?.[id] ?? ok), latencyMs: 40 + index * 17 }));
  const report: HealthReport = { status: aggregateStatus(checks), checkedAt: new Date().toISOString(), checks };
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
