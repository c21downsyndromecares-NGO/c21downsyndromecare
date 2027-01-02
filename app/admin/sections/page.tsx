import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { mediaManageRoles, roleCanAccess } from "@/lib/admin-cms";
import { evaluateMediaPublication, type ConsentSummary } from "@/lib/media-service";
import { globalRoute, publicRoutes, sectionRegistry } from "@/lib/cms-sections";
import { pageLabels } from "@/lib/admin-nav";
import { AdminShell } from "../AdminShell";
import { describeContent, describeLive } from "@/lib/live-content";
import { SectionEditor, type AssetOption, type HistoryEntry } from "../SectionEditor";
import { sectionEditor } from "@/lib/layout-classes";
import { AdminBreadcrumb } from "../AdminBreadcrumb";
import { publicPathForRoute } from "@/lib/admin-ux";
import { buttonClass } from "@/lib/button-classes";
import { notice } from "@/lib/page-classes";
import { adminMediaGrid } from "@/lib/admin-classes";
import { SectionTabsEditor } from "../SectionTabsEditor";
import { parseSectionContent } from "@/lib/cms-sections";

export const metadata = { title: "Pages" };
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
    supabase.from("cms_site_sections").select("id,route,section_key,section_type,position,content,updated_at").in("route", [route, globalRoute]),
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
  const slots = route === globalRoute
    ? sectionRegistry.filter((slot) => slot.route === globalRoute)
    : sectionRegistry.filter((slot) => slot.route === route);
  const previewSlots = route === globalRoute
    ? slots
    : [...sectionRegistry.filter((slot) => slot.route === globalRoute), ...slots];
  const savedKeys = (drafts ?? []).filter((row) => row.route === route).sort((a, b) => a.position - b.position).map((row) => row.section_key);
  const historyBySection = new Map<string, HistoryEntry[]>();
  const historyFallback = { used: false };
  const summarise = (content: unknown) => describeContent(content).slice(0, 2).map((field) => `${field.label}: ${field.value}`.slice(0, 120)).join(" · ");
  await Promise.all((drafts ?? []).map(async (row) => {
    const { data, error } = await supabase.rpc("list_cms_section_history", { p_section_id: row.id });
    if (!error && data) {
      historyBySection.set(row.id, (data as { id: string; created_at: string; reason: string; actor_label: string | null; is_live: boolean; content: unknown }[]).map((entry) => ({ id: entry.id, created_at: entry.created_at, reason: entry.reason, actor: entry.actor_label, isLive: entry.is_live, summary: summarise(entry.content) })));
      return;
    }
    // History function not available yet: fall back to the snapshot table without actors or live markers.
    historyFallback.used = true;
    const { data: snapshots } = await supabase.from("cms_section_snapshots").select("id,created_at,reason,content").eq("section_id", row.id).order("created_at", { ascending: false }).limit(20);
    historyBySection.set(row.id, (snapshots ?? []).map((snapshot) => ({ id: snapshot.id, created_at: snapshot.created_at, reason: snapshot.reason, actor: null, isLive: false, summary: summarise(snapshot.content) })));
  }));
  const historyNote = historyFallback.used ? "Earlier versions are shown without names, and bringing a version back isn’t available yet. Ask your administrator to check Site Health & Security." : null;
  const swap = (key: string, delta: number) => {
    const index = savedKeys.indexOf(key);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= savedKeys.length) return null;
    const next = [...savedKeys];
    [next[index], next[target]] = [next[target], next[index]];
    return next.join(",");
  };

  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <AdminBreadcrumb trail={[{ href: "/admin/area/content", label: "Edit Website Pages & Stories" }]} />
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1>{pageLabels[route] ?? route}</h1>
        <p>{route === globalRoute ? "Changes here appear in the menu at the top and the footer at the bottom of every page." : `Changes here update the ${pageLabels[route] ?? "selected"} page that visitors see.`} Pick a part of the page, change it, then press <strong>Publish</strong>. Saving only keeps a draft, so visitors see nothing new until you publish.</p></div>
      <Link className={buttonClass("outline")} href={publicPathForRoute(route)} target="_blank" rel="noopener">View live page ↗</Link>
    </div>
    <nav aria-label="Choose a page to edit" className={sectionEditor.routeNav}>
      {[...publicRoutes, globalRoute].map((item) => <Link key={item} href={`/admin/sections?route=${encodeURIComponent(item)}`} aria-current={item === route ? "page" : undefined} className={item === route ? "badge" : "text-link"}>{pageLabels[item] ?? item}</Link>)}
    </nav>
    {!canEdit && <p className={notice}>You can look at this page but not change it. Only owners, administrators and editors can make edits.</p>}
    <SectionTabsEditor
      tabs={slots.map((slot) => {
        const row = draftByKey.get(`${slot.route}|${slot.key}`);
        const publishedContent = row ? publishedById.get(row.id) ?? null : null;
        const status = publishedContent != null
          ? JSON.stringify(publishedContent) === JSON.stringify(row?.content) ? "Live" : "Unpublished changes"
          : row ? "Unpublished changes" : "Original text";
        return { key: `${slot.route}|${slot.key}`, label: slot.label, status };
      })}
      cards={Object.fromEntries(slots.map((slot) => {
        const row = draftByKey.get(`${slot.route}|${slot.key}`);
        const card = <SectionEditor key={`${slot.route}|${slot.key}`} slot={slot} sectionId={row?.id ?? null} draft={row?.content ?? null}
          published={row ? publishedById.get(row.id) ?? null : null} live={describeLive(slot, row ? publishedById.get(row.id) ?? null : null)} history={row ? historyBySection.get(row.id) ?? [] : []} historyNote={historyNote}
          assets={assets} canEdit={canEdit} updatedAt={row?.updated_at ?? null} moveUp={slot.route === route ? swap(slot.key, -1) : null} moveDown={slot.route === route ? swap(slot.key, 1) : null}
          pageTitle={pageLabels[route] ?? route}
          pageSections={previewSlots.map((previewSlot) => {
            const previewRow = draftByKey.get(`${previewSlot.route}|${previewSlot.key}`);
            const liveContent = previewRow ? publishedById.get(previewRow.id) ?? null : null;
            return { slot: previewSlot, content: liveContent == null ? null : parseSectionContent(previewSlot.type, liveContent).content };
          })} />;
        return [`${slot.route}|${slot.key}`, card];
      }))}
    />
  </AdminShell>;
}
