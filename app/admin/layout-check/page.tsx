import { notFound } from "next/navigation";
import { getSlotSeed, sectionRegistry } from "@/lib/cms-sections";
import { describeLive } from "@/lib/live-content";
import { AdminShell } from "../AdminShell";
import { AdminDashboard } from "../AdminDashboard";
import { buildAdminNav, buildQuickTasks } from "@/lib/admin-nav";
import { AdminBreadcrumb } from "../AdminBreadcrumb";
import { LedgerReadinessView } from "../LedgerReadinessView";
import { envStatusGroups } from "@/lib/env-status";
import { DonationAppreciation } from "@/components/DonationAppreciation";
import { SitewideHealth } from "../SitewideHealth";
import { NewsletterOutreach } from "../NewsletterOutreach";
import { getSiteUrl } from "@/lib/site-url";
import { AdminSearch } from "../AdminSearch";
import { SectionEditor } from "../SectionEditor";
import { SectionTabsEditor } from "../SectionTabsEditor";
import { PageRouteNav } from "../PageRouteNav";
import { eyebrow } from "@/lib/ui-classes";
import { adminMediaGrid } from "@/lib/admin-classes";

export const metadata = { title: "Admin layout check", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Static fixture for the Playwright responsiveness suite. It reads no session or data and returns 404 unless E2E_ADMIN_FIXTURE=1 is set on the server.
export default async function AdminLayoutCheck({ searchParams }: { searchParams: Promise<{ health?: string; view?: string }> }) {
  const { health, view } = await searchParams;
  if (process.env.E2E_ADMIN_FIXTURE !== "1") notFound();
  if (view === "home") {
    const analytics = { configured: false, hostname: "fixture", range: "7d" as const, totals: { pageviews: 0, visits: 0, avgVisitDurationSeconds: 0, bounceRate: 0 }, series: [], topPages: [], referrers: [], devices: [], topCountries: [], vitals: { lcpMs: null, inpMs: null, cls: null } };
    return <AdminShell email="fixture@example.invalid" role="owner" idleGuard={false}>
      <AdminDashboard areas={buildAdminNav("owner").filter((group) => group.id !== "system")} tasks={buildQuickTasks("owner")} newsletterActive={142} analytics={analytics} incidentCount={0} healthEndpoint="/admin/layout-check/health?state=healthy" />
    </AdminShell>;
  }
  if (view === "sections") {
    const slots = sectionRegistry.filter((item) => item.route === "/" && ["gallery", "faq"].includes(item.key));
    const asset = { id: "9f9619ff-8b86-4d11-b42d-00c04fc964ff", label: "Fixture image", publishable: true, media: { url: "/c21-logo.png", alt: "Fixture logo", decorative: false, caption: "" } };
    return <AdminShell email="fixture@example.invalid" role="owner" idleGuard={false}>
      <h1>Home</h1>
      <PageRouteNav route="/" />
      <SectionTabsEditor
        tabs={slots.map((item) => ({ key: item.key, label: item.label, status: "Original text" }))}
        cards={Object.fromEntries(slots.map((item) => [item.key, <SectionEditor key={item.key} slot={item} sectionId={null} draft={null} published={null} live={describeLive(item, null)} history={[]} historyNote={null} assets={[asset]} canEdit moveUp={null} moveDown={null} pageTitle="Home" showLiveLink={false}
          pageSections={slots.map((previewSlot) => ({ slot: previewSlot, content: null }))} />]))}
      />
    </AdminShell>;
  }
  const slot = sectionRegistry.find((item) => item.route === "/about" && item.key === "story")!;
  const published = { heading: "A long published heading that should wrap inside the card without creating horizontal page overflow", body: "Paragraph one of the live copy.\n\nParagraph two of the live copy with a veryveryveryveryveryveryveryveryveryveryverylongunbrokenwordtocheckwrapping." };
  return <AdminShell email="fixture@example.invalid" role="owner" idleGuard={false}>
    <SitewideHealth endpoint={`/admin/layout-check/health?state=${health === "degraded" || health === "critical" ? health : "healthy"}`} />
    <NewsletterOutreach siteUrl={getSiteUrl()} summary={{ available: true, emailConfigured: true, senders: { single: "Chromosome 21 Down Syndrome Care Foundation <newsletter@c21downsyndromecare.org>", bulk: "Chromosome 21 Down Syndrome Care Foundation <newsletter@c21downsyndromecare.org>" }, signature: "Warm regards,\nFrom the C21 Down Syndrome Care Foundation Team", counts: { active: 142, total: 168, unsubscribed: 26 }, campaigns: [{ id: "c1", subject: "Fixture campaign subject", recipient_count: 140, sent_count: 140, failed_count: 0, status: "sent", created_at: "2026-12-20T09:00:00Z" }] }} />
    <p className={eyebrow}>Fixture</p>
    <h1>Pages</h1>
    <AdminBreadcrumb trail={[{ href: "/admin/area/content", label: "Edit Website Pages & Stories" }]} />
    <div className={adminMediaGrid} data-cms-editor={view === "preview" ? "" : undefined}>
      <SectionEditor slot={slot} sectionId="6f9619ff-8b86-4d11-b42d-00c04fc964ff" draft={published} published={published} live={describeLive(slot, published)}
        history={[{ id: "7f9619ff-8b86-4d11-b42d-00c04fc964ff", created_at: "2026-12-22T10:00:00Z", reason: "publish", actor: "editor", isLive: true, summary: "Heading: A long published heading" }, { id: "8f9619ff-8b86-4d11-b42d-00c04fc964ff", created_at: "2026-12-20T09:30:00Z", reason: "publish", actor: "owner", isLive: false, summary: "Heading: Earlier version" }]}
        historyNote={null} assets={[]} canEdit moveUp={null} moveDown={null} pageTitle="About" pageSections={[{ slot, content: published }]} />
      {(() => {
        const video = sectionRegistry.find((item) => item.route === "/about" && item.key === "video")!;
        const assetId = "9f9619ff-8b86-4d11-b42d-00c04fc964ff";
        const liveVideo = { heading: "Watch our story", youtubeUrl: "", caption: "A morning at our summer art class.", mediaAssetId: "" };
        const draftVideo = { ...liveVideo, caption: "A morning at our summer art class, with families and volunteers.", mediaAssetId: assetId };
        const assets = [{ id: assetId, label: "Summer art class", publishable: true, media: { url: "/c21-logo.png", alt: "Children painting together at the summer art class", decorative: false, caption: "" } }];
        return <SectionEditor slot={video} sectionId="5f9619ff-8b86-4d11-b42d-00c04fc964ff" draft={draftVideo} published={liveVideo} live={describeLive(video, liveVideo)} history={[]} historyNote={null}
          assets={assets} canEdit moveUp={null} moveDown={null} updatedAt="2027-01-01T09:30:00Z" />;
      })()}
      {(() => {
        const footer = sectionRegistry.find((item) => item.key === "site-footer")!;
        return <SectionEditor slot={footer} sectionId={null} draft={null} published={null} live={describeLive(footer, null)} history={[]} historyNote={null} assets={[]} canEdit moveUp={null} moveDown={null} key={getSlotSeed(footer) ? "footer" : "x"} />;
      })()}
    </div>
    <LedgerReadinessView ready={false} blocked={false} channels={["card", "bank"]} bank={["bank_transfer", "ussd"]} groups={envStatusGroups({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", PAYSTACK_SECRET_KEY: "x", RESEND_API_KEY: "x", PAYSTACK_ENABLED_CHANNELS: "card,bank_transfer,ussd" })}
      readiness={{ ready: false, env: [], schema: { ok: false, problems: [{ table: "donations", kind: "schema", code: "42703", target: "channel" }] }, rpc: { ok: false, kind: "schema", code: "PGRST202" }, pendingMigrations: ["202612240001_fix_prepare_donation_intent_rpc.sql", "202612240002_allow_bank_donation_channel.sql"] }} />
    <DonationAppreciation donation={{ reference: "c21_0123456789abcdef0123456789abcdef", amount_kobo: 2500, currency: "USD", frequency: "monthly" }} manageToken="fixture-token" />
    <AdminSearch moduleId="donations" title="Donations" />
  </AdminShell>;
}
