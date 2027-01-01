import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getAdminModule } from "@/lib/admin-cms";
import { emailTemplateKeys } from "@/lib/email-templates";
import { AdminShell } from "../AdminShell";
import { AdminBreadcrumb } from "../AdminBreadcrumb";
import { EmailTemplateEditor } from "../EmailTemplateEditor";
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
    <AdminBreadcrumb trail={[{ href: "/admin/area/giving", label: "Donations & Charity Settings" }]} />
    <h1>Email templates</h1>
    <p>Change the wording of the automatic emails people receive, such as thank-you and confirmation messages. Write plain text only. Words in double curly brackets, like <code>{"{{name}}"}</code>, are filled in automatically for each person. If a template is switched off, the standard wording is used.</p>
    {error && <p className={notice} role="alert">We couldn’t load the email templates right now. Try again shortly, or ask your administrator to check Site Health &amp; Security.</p>}
    {!writeAllowed && <p className={notice}>Your role can view templates but only owners and administrators can change them.</p>}
    <div className={adminMediaGrid}>
      {emailTemplateKeys.map((key) => <EmailTemplateEditor key={key} templateKey={key} saved={saved.get(key) ?? null} canEdit={writeAllowed} />)}
    </div>
  </AdminShell>;
}
