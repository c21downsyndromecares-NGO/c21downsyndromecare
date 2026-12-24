import { formatMoney } from "@/lib/donation-config";
import { hiddenVolunteerPortraits, type HiddenPortrait } from "@/lib/volunteer-visibility";
import { ConsentPublish } from "../ConsentPublish";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminModule } from "@/lib/admin-cms";
import { listAdminRows } from "@/lib/admin-data";
import { areaForPath, buildAdminNav } from "@/lib/admin-nav";
import { getAdminSession } from "@/lib/admin-auth";
import { AdminShell } from "../AdminShell";
import { LedgerReadinessBanner } from "../LedgerReadinessBanner";
import { AdminArchiveButton, AdminDeleteButton, AdminEmailRetryButton, AdminMoveButtons, AdminRecordEditor, AdminWorkflowForm } from "../AdminRecordEditor";
import { AdminMediaItem, AdminMediaUpload } from "../AdminMediaTools";
import { AdminSubscriptionCancelButton } from "../AdminSubscriptionCancel";
import type { ConsentSummary } from "@/lib/media-service";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";
import { notice, textLink } from "@/lib/page-classes";
import { adminHeading, adminMediaGrid, adminPagination, adminRowActions, adminSearch, adminTable, adminTableWrap } from "@/lib/admin-classes";

type Props = {
  params: Promise<{ module: string }>;
  searchParams: Promise<{ q?: string; page?: string; edit?: string; create?: string }>;
};

export const dynamic = "force-dynamic";

export default async function AdminModulePage({ params, searchParams }: Props) {
  const [{ module: moduleId }, query] = await Promise.all([params, searchParams]);
  const cmsModule = getAdminModule(moduleId);
  if (!cmsModule) notFound();
  const session = await getAdminSession();
  if (!session) redirect("/admin");
  const pageNumber = Math.max(1, Math.min(10000, Number.parseInt(query.page ?? "1", 10) || 1));
  const result = await listAdminRows(moduleId, query.q ?? "", pageNumber, query.edit);
  if (!result.ok && result.reason === "forbidden") redirect("/admin");
  if (!result.ok && result.reason === "missing") notFound();
  const writeAllowed = Boolean(cmsModule.writeRoles?.includes(session.role));
  const isCreate = query.create === "1" && writeAllowed && Boolean(cmsModule.fields);
  if (query.edit && !writeAllowed) redirect(`/admin/${cmsModule.id}`);
  const consentById = new Map<string, ConsentSummary>();
  if (cmsModule.id === "media" && result.ok) {
    const consentIds = [...new Set(result.rows.map((row) => row.consent_record_id).filter((value): value is string => typeof value === "string"))];
    if (consentIds.length > 0) {
      const { data } = await session.supabase.from("consent_records")
        .select("id,consent_type,subject_type,granted,guardian_confirmed,withdrawn_at").in("id", consentIds);
      for (const consent of data ?? []) consentById.set(consent.id, consent as ConsentSummary);
    }
  }
  let hiddenVolunteers: HiddenPortrait[] = [];
  if (cmsModule.id === "volunteer-profiles" && result.ok) {
    const assetIds = [...new Set(result.rows.map((row) => row.media_asset_id).filter((value): value is string => typeof value === "string" && value !== ""))];
    if (assetIds.length > 0) {
      const { data } = await session.supabase.from("media_assets").select("id").in("id", assetIds).eq("published", true).is("archived_at", null);
      hiddenVolunteers = hiddenVolunteerPortraits(result.rows, new Set((data ?? []).map((asset) => asset.id)));
    }
  }
  const pages = result.ok ? Math.max(1, Math.ceil(result.count / 20)) : 1;

  const area = areaForPath(`/admin/${cmsModule.id}`);
  const areaTitle = buildAdminNav(session.role).find((group) => group.id === area)?.title ?? "Administration";
  const areaHref = area ? `/admin/area/${area}` : "/admin";
  return <AdminShell email={session.user.email ?? "Administrator"} role={session.role}>
    <p className={eyebrow}><Link href="/admin">Dashboard</Link> / <Link href={areaHref}>{areaTitle}</Link></p>
    <div className={adminHeading}><div><h1>{cmsModule.title}</h1><p>{result.ok ? `${result.count} record${result.count === 1 ? "" : "s"}` : "Records unavailable"}</p></div>
      {writeAllowed && cmsModule.fields && <Link href={`/admin/${cmsModule.id}?create=1`} className={buttonClass("primary")}>Create new</Link>}
    </div>
    {(cmsModule.id === "donations" || cmsModule.id === "subscriptions") && <LedgerReadinessBanner />}
    {!result.ok && <div className={notice} role="alert"><p><strong>We couldn’t load {cmsModule.title.toLowerCase()} right now.</strong> This is usually temporary, or this part of the system hasn’t been set up yet. Nothing has been lost.</p>
      <p><Link className={buttonClass("outline", { small: true })} href={`/admin/${cmsModule.id}${query.q ? `?q=${encodeURIComponent(query.q)}` : ""}`}>Try again</Link> If it keeps happening, ask your administrator to check System / Diagnostics.</p></div>}
    {hiddenVolunteers.length > 0 && <div className={notice} role="alert"><p><strong>{hiddenVolunteers.map((item) => item.name).join(", ")} {hiddenVolunteers.length === 1 ? "is" : "are"} not showing on the website yet.</strong> The portrait is still unpublished in <Link href="/admin/media">Media &amp; Consent</Link>, so it won’t show publicly yet. Confirm consent below to publish {hiddenVolunteers.length === 1 ? "it" : "each"} in one click.</p>{hiddenVolunteers.map((item) => <p key={item.id}><ConsentPublish mediaId={item.mediaAssetId} volunteerId={item.id} label={`Confirm consent & publish portrait${hiddenVolunteers.length > 1 ? ` — ${item.name}` : ""}`} /></p>)}</div>}
    {result.ok && cmsModule.fields && (isCreate || query.edit) && <AdminRecordEditor module={cmsModule} record={result.current} />}
    {cmsModule.id === "media" && writeAllowed && <AdminMediaUpload />}
    <form className={adminSearch} action={`/admin/${cmsModule.id}`} role="search">
      <label htmlFor="admin-search">Search {cmsModule.title.toLowerCase()}</label>
      <input id="admin-search" name="q" type="search" maxLength={80} defaultValue={query.q ?? ""} />
      <button className={buttonClass("outline")} type="submit">Search</button>
      {query.q && <Link href={`/admin/${cmsModule.id}`}>Clear</Link>}
    </form>
    {result.ok && result.rows.length > 0
      ? cmsModule.id === "media"
        ? <div className={adminMediaGrid}>{result.rows.map((row) => <AdminMediaItem key={String(row.id)} record={row} consent={consentById.get(String(row.consent_record_id)) ?? null} />)}</div>
        : <div className={adminTableWrap}><table className={adminTable}><thead><tr>{cmsModule.displayColumns.map((column) => <th scope="col" key={column}>{columnLabel(column)}</th>)}<th scope="col">Actions</th></tr></thead>
          <tbody>{result.rows.map((row) => <tr key={String(row.id)}>{cmsModule.displayColumns.map((column) => <td key={column}>{formatCell(row, column)}</td>)}
            <td className={adminRowActions}>
              {cmsModule.fields && writeAllowed && <Link className={textLink} href={`/admin/${cmsModule.id}?edit=${encodeURIComponent(String(row.id))}`}>Edit</Link>}
              {cmsModule.fields && typeof row.slug === "string" && writeAllowed && <Link className={textLink} href={`/admin/preview/${cmsModule.id}/${encodeURIComponent(row.slug)}`}>Preview</Link>}
              {cmsModule.workflowStatuses && <AdminWorkflowForm module={cmsModule} id={String(row.id)} currentStatus={String(row.status)} />}
              {cmsModule.id === "email-jobs" && <AdminEmailRetryButton id={String(row.id)} status={String(row.status)} attempts={Number(row.attempts)} maxAttempts={Number(row.max_attempts)} />}
              {cmsModule.id === "subscriptions" && ["owner", "admin", "finance"].includes(session.role) && <AdminSubscriptionCancelButton id={String(row.id)} status={String(row.status)} />}
              {cmsModule.id === "volunteer-profiles" && writeAllowed && <AdminMoveButtons module={cmsModule} id={String(row.id)} name={String(row.name)} />}
              {cmsModule.canDelete && writeAllowed && <AdminDeleteButton module={cmsModule} id={String(row.id)} />}
              {cmsModule.canArchive && cmsModule.fields && writeAllowed && <AdminArchiveButton module={cmsModule} id={String(row.id)} />}
            </td>
          </tr>)}</tbody></table></div>
      : result.ok && <p className="empty-state">{query.q ? "No records match this search." : `No ${cmsModule.title.toLowerCase()} are available yet.`}</p>}
    {result.ok && pages > 1 && <nav className={adminPagination} aria-label="Record pages">
      {pageNumber > 1 && <Link className={buttonClass("outline")} href={`/admin/${cmsModule.id}?page=${pageNumber - 1}${query.q ? `&q=${encodeURIComponent(query.q)}` : ""}`}>Previous</Link>}
      <span>Page {pageNumber} of {pages}</span>
      {pageNumber < pages && <Link className={buttonClass("outline")} href={`/admin/${cmsModule.id}?page=${pageNumber + 1}${query.q ? `&q=${encodeURIComponent(query.q)}` : ""}`}>Next</Link>}
    </nav>}
  </AdminShell>;
}

const columnLabels: Record<string, string> = {
  amount_kobo: "amount", "donation_plans.amount_kobo": "amount", "donation_plans.currency": "currency",
  "donors.full_name": "donor", "donors.email": "donor email", public_anonymous: "anonymous publicly",
};
const columnLabel = (column: string) => columnLabels[column] ?? column.replaceAll("_", " ");

// Columns may be nested (e.g. "donors.email") for rows that embed a related record.
function formatCell(row: Record<string, unknown>, column: string): string {
  const path = column.split(".");
  const leaf = path.pop() ?? column;
  const container = path.reduce<Record<string, unknown> | undefined>((value, key) => value?.[key] && typeof value[key] === "object" ? value[key] as Record<string, unknown> : undefined, row);
  const value = container?.[leaf];
  if (leaf === "amount_kobo" && typeof value === "number" && typeof container?.currency === "string") return formatMoney(value, container.currency);
  if (column === "status" && value === "verified" && "reference" in row) return "confirmed";
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return "[structured value]";
  const text = String(value);
  return text.length > 140 ? `${text.slice(0, 137)}…` : text;
}
