import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { mediaManageRoles, roleCanAccess } from "@/lib/admin-cms";
import { evaluateMediaPublication, type ConsentSummary } from "@/lib/media-service";
import { globalRoute, publicRoutes, sectionRegistry } from "@/lib/cms-sections";
import { AdminShell } from "../AdminShell";
import { SectionEditor, type AssetOption } from "../SectionEditor";

export const metadata = { title: "Site sections" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ route?: string }> };

export default async function SectionsPage({ searchParams }: Props) {
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  if (!["owner", "admin", "editor", "reviewer"].includes(session.role)) redirect("/admin");
  const canEdit = roleCanAccess(session.role, mediaManageRoles);
  const { route: requested } = await searchParams;
  const route = requested && [globalRoute, ...publicRoutes].includes(requested as never) ? requested : "/";
  const { supabase } = session;

  const [{ data: drafts }, { data: publishedRows }, { data: mediaRows }, { data: consents }] = await Promise.all([
    supabase.from("cms_site_sections").select("id,route,section_key,section_type,position,content").in("route", [route, globalRoute]),
    supabase.from("cms_published_sections").select("section_id,content").in("route", [route, globalRoute]),
    supabase.from("media_assets").select("id,storage_path,alt_text,decorative,caption,published,consent_record_id,archived_at").is("archived_at", null).order("created_at", { ascending: false }).limit(60),
    supabase.from("consent_records").select("id,consent_type,subject_type,granted,guardian_confirmed,withdrawn_at").eq("consent_type", "publication"),
  ]);
  const consentById = new Map((consents ?? []).map((consent) => [consent.id, consent as ConsentSummary]));
  const assets: AssetOption[] = await Promise.all((mediaRows ?? []).map(async (asset) => {
    const publishable = asset.published && evaluateMediaPublication(asset, asset.consent_record_id ? consentById.get(asset.consent_record_id) : null).ok;
    const { data: signed } = await supabase.storage.from("c21-media").createSignedUrl(asset.storage_path, 3600);
    return {
      id: asset.id, publishable,
      label: (asset.caption || asset.alt_text || asset.storage_path.split("/").pop() || asset.id).slice(0, 60),
      media: signed?.signedUrl ? { url: signed.signedUrl, alt: asset.alt_text, decorative: asset.decorative, caption: asset.caption } : null,
    };
  }));

  const publishedById = new Map((publishedRows ?? []).map((row) => [row.section_id, row.content]));
  const draftByKey = new Map((drafts ?? []).map((row) => [`${row.route}|${row.section_key}`, row]));
  const slots = sectionRegistry.filter((slot) => slot.route === route || slot.route === globalRoute);
  const savedKeys = (drafts ?? []).filter((row) => row.route === route).sort((a, b) => a.position - b.position).map((row) => row.section_key);
  const snapshotsBySection = new Map<string, { id: string; created_at: string }[]>();
  const sectionIds = (drafts ?? []).map((row) => row.id);
  if (sectionIds.length) {
    const { data: snapshots } = await supabase.from("cms_section_snapshots").select("id,section_id,created_at").in("section_id", sectionIds).order("created_at", { ascending: false }).limit(200);
    for (const snapshot of snapshots ?? []) snapshotsBySection.set(snapshot.section_id, [...(snapshotsBySection.get(snapshot.section_id) ?? []), snapshot].slice(0, 10));
  }
  const swap = (key: string, delta: number) => {
    const index = savedKeys.indexOf(key);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= savedKeys.length) return null;
    const next = [...savedKeys];
    [next[index], next[target]] = [next[target], next[index]];
    return next.join(",");
  };

  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <p className="eyebrow"><Link href="/admin">Dashboard</Link> / Content</p>
    <h1>Site sections</h1>
    <p>Edit each section as a draft, preview it at mobile, tablet and desktop widths, then publish. Images need verified publication consent (guardian-confirmed for children); drafts that reference unconsented images cannot be published. Every change is recorded in the audit log, and each publish stores a snapshot you can restore.</p>
    <nav aria-label="Choose route" className="section-route-nav">
      {[globalRoute, ...publicRoutes].map((item) => <Link key={item} href={`/admin/sections?route=${encodeURIComponent(item)}`} aria-current={item === route ? "page" : undefined} className={item === route ? "badge" : "text-link"}>{item === globalRoute ? "Header & footer" : item}</Link>)}
    </nav>
    {!canEdit && <p className="notice">Your role can view sections but only owners, administrators and editors can change them.</p>}
    <div className="admin-media-grid">
      {slots.map((slot) => {
        const row = draftByKey.get(`${slot.route}|${slot.key}`);
        return <SectionEditor key={`${slot.route}|${slot.key}`} slot={slot} sectionId={row?.id ?? null} draft={row?.content ?? null}
          published={row ? publishedById.get(row.id) ?? null : null} snapshots={row ? snapshotsBySection.get(row.id) ?? [] : []}
          assets={assets} canEdit={canEdit} moveUp={slot.route === route ? swap(slot.key, -1) : null} moveDown={slot.route === route ? swap(slot.key, 1) : null} />;
      })}
    </div>
  </AdminShell>;
}
