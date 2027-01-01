import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getOutreachSummary } from "@/lib/newsletter-service.server";
import { getSiteUrl } from "@/lib/site-url";
import { AdminShell } from "../AdminShell";
import { NewsletterWorkspace } from "../NewsletterWorkspace";

export const metadata = { title: "Newsletter & Email Outreach" };
export const dynamic = "force-dynamic";

export default async function AdminNewsletterPage() {
  const session = await getAdminSession();
  if (!session || !["owner", "admin"].includes(session.role)) redirect("/admin");
  const summary = await getOutreachSummary();
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <NewsletterWorkspace summary={summary} siteUrl={getSiteUrl()} />
  </AdminShell>;
}
