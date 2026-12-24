import { notFound } from "next/navigation";
import { getSlotSeed, sectionRegistry } from "@/lib/cms-sections";
import { describeLive } from "@/lib/live-content";
import { AdminShell } from "../AdminShell";
import { AdminSearch } from "../AdminSearch";
import { SectionEditor } from "../SectionEditor";
import { eyebrow } from "@/lib/ui-classes";
import { adminMediaGrid } from "@/lib/admin-classes";

export const metadata = { title: "Admin layout check", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Static fixture for the Playwright responsiveness suite. It reads no session or data and returns 404 unless E2E_ADMIN_FIXTURE=1 is set on the server.
export default function AdminLayoutCheck() {
  if (process.env.E2E_ADMIN_FIXTURE !== "1") notFound();
  const slot = sectionRegistry.find((item) => item.route === "/about" && item.key === "story")!;
  const published = { heading: "A long published heading that should wrap inside the card without creating horizontal page overflow", body: "Paragraph one of the live copy.\n\nParagraph two of the live copy with a veryveryveryveryveryveryveryveryveryveryverylongunbrokenwordtocheckwrapping." };
  return <AdminShell email="fixture@example.invalid" role="owner" idleGuard={false}>
    <p className={eyebrow}>Fixture</p>
    <h1>Pages</h1>
    <div className={adminMediaGrid}>
      <SectionEditor slot={slot} sectionId="6f9619ff-8b86-4d11-b42d-00c04fc964ff" draft={published} published={published} live={describeLive(slot, published)}
        history={[{ id: "7f9619ff-8b86-4d11-b42d-00c04fc964ff", created_at: "2026-12-22T10:00:00Z", reason: "publish", actor: "editor", isLive: true, summary: "Heading: A long published heading" }, { id: "8f9619ff-8b86-4d11-b42d-00c04fc964ff", created_at: "2026-12-20T09:30:00Z", reason: "publish", actor: "owner", isLive: false, summary: "Heading: Earlier version" }]}
        historyNote={null} assets={[]} canEdit moveUp={null} moveDown={null} />
      {(() => {
        const footer = sectionRegistry.find((item) => item.key === "site-footer")!;
        return <SectionEditor slot={footer} sectionId={null} draft={null} published={null} live={describeLive(footer, null)} history={[]} historyNote={null} assets={[]} canEdit moveUp={null} moveDown={null} key={getSlotSeed(footer) ? "footer" : "x"} />;
      })()}
    </div>
    <AdminSearch moduleId="donations" title="Donations" />
  </AdminShell>;
}
