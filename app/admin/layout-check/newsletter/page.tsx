import { notFound } from "next/navigation";
import { getSiteUrl } from "@/lib/site-url";
import { AdminShell } from "../../AdminShell";
import { NewsletterWorkspace } from "../../NewsletterWorkspace";

export const metadata = { title: "Admin newsletter check", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Static fixture of /admin/newsletter for the Playwright suite; 404 unless E2E_ADMIN_FIXTURE=1.
export default function AdminNewsletterCheck() {
  if (process.env.E2E_ADMIN_FIXTURE !== "1") notFound();
  return <AdminShell email="fixture@example.invalid" role="owner" idleGuard={false}>
    <NewsletterWorkspace siteUrl={getSiteUrl()} summary={{ available: true, emailConfigured: true, senders: { single: "Chromosome 21 Down Syndrome Care Foundation <newsletter@c21downsyndromecare.org>", bulk: "Chromosome 21 Down Syndrome Care Foundation <newsletter@c21downsyndromecare.org>" }, signature: "Warm regards,\nFrom the C21 Down Syndrome Care Foundation Team", counts: { active: 142, total: 168, unsubscribed: 26 }, campaigns: [{ id: "c1", subject: "Fixture campaign subject", recipient_count: 140, sent_count: 140, failed_count: 0, status: "sent", created_at: "2026-12-20T09:00:00Z" }] }} />
  </AdminShell>;
}
