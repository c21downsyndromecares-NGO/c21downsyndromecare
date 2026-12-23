import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getAdminModule, type AdminModuleId } from "@/lib/admin-cms";
import { cms } from "@/lib/layout-classes";
import { eyebrow, lead } from "@/lib/ui-classes";

type Props = { params: Promise<{ module: string; slug: string }> };
const previewModules: AdminModuleId[] = ["pages", "programs", "stories", "events", "resources"];

export const dynamic = "force-dynamic";

export default async function AdminPreviewPage({ params }: Props) {
  const { module: moduleId, slug } = await params;
  const cmsModule = getAdminModule(moduleId);
  if (!cmsModule || !previewModules.includes(cmsModule.id)) notFound();
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!cmsModule.readRoles.includes(session.role)) redirect("/admin");
  const { data: record, error } = await session.supabase.from(cmsModule.table)
    .select(cmsModule.columns.join(",")).eq("slug", slug).maybeSingle();
  if (error) throw new Error("Preview content could not be loaded.");
  if (!record) notFound();
  const content = record as unknown as Record<string, unknown>;
  const pageId = cmsModule.id === "pages" ? content.id : null;
  let sections: { heading: string | null; body: string; position: number }[] = [];
  if (pageId) {
    const { data, error } = await session.supabase.from("cms_sections").select("heading,body,position").eq("page_id", String(pageId)).order("position");
    if (error) throw new Error("Preview sections could not be loaded.");
    sections = data ?? [];
  }

  return <main className="admin-preview">
    <p className={eyebrow}>Private preview · {String(content.status)}</p>
    <h1>{String(content.title ?? "Untitled")}</h1>
    <p className={lead}>{String(content.summary ?? content.description ?? "")}</p>
    {cmsModule.id === "pages" ? sections?.map((section) => <section className={cms.section} key={section.position}>
      {section.heading && <h2>{section.heading}</h2>}
      {section.body.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
    </section>) : typeof content.body === "string" && <div className="story-body">
      {content.body.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
    </div>}
    <p>This preview is available only to an authorised administrator and is not public.</p>
  </main>;
}
