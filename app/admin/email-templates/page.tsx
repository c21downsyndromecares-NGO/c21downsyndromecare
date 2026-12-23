import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getAdminModule } from "@/lib/admin-cms";
import { emailTemplateKeys } from "@/lib/email-templates";
import { AdminShell } from "../AdminShell";
import { EmailTemplateEditor } from "../EmailTemplateEditor";
import { eyebrow } from "@/lib/ui-classes";
import { notice } from "@/lib/page-classes";
import { adminMediaGrid } from "@/lib/admin-classes";

export const metadata = { title: "Email templates" };
export const dynamic = "force-dynamic";

export default async function EmailTemplatesPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const cmsModule = getAdminModule("email-templates");
  if (!cmsModule || !cmsModule.readRoles.includes(session.role)) redirect("/admin");
  const writeAllowed = Boolean(cmsModule.writeRoles?.includes(session.role));
  const { data, error } = await session.supabase.from("email_templates").select("template_key,subject,body,enabled");
  const saved = new Map((data ?? []).map((row) => [row.template_key, row]));

  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <p className={eyebrow}><Link href="/admin">Dashboard</Link> / Administration</p>
    <h1>Email templates</h1>
    <p>Edit transactional wording. Templates are plain text: HTML is never interpreted, and only the listed <code>{"{{placeholders}}"}</code> are replaced, with values escaped. Disabled or missing templates use the built-in wording. Edits are recorded in the audit log.</p>
    {error && <p className={notice} role="alert">We couldn’t load the email templates right now. Try again shortly, or ask your administrator to check System / Diagnostics.</p>}
    {!writeAllowed && <p className={notice}>Your role can view templates but only owners and administrators can change them.</p>}
    <div className={adminMediaGrid}>
      {emailTemplateKeys.map((key) => <EmailTemplateEditor key={key} templateKey={key} saved={saved.get(key) ?? null} canEdit={writeAllowed} />)}
    </div>
  </AdminShell>;
}
