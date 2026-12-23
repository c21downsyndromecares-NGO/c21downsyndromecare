import assert from "node:assert/strict";
import { test } from "node:test";
import { extractMediaIds, findSlot, getSlotSeed, parseSectionContent, sectionDefaults, sectionRegistry, sectionTypes, validateSectionContent } from "../app/lib/cms-sections";
import {
  publishSection, reorderSections, restoreSection, rollbackSection, saveSectionDraft, unpublishSection,
  type SectionDeps, type SectionRow, type SnapshotRow,
} from "../app/lib/cms-section-service";
import type { ConsentSummary, MediaAsset } from "../app/lib/media-service";

const MEDIA_ID = "6f9619ff-8b86-4d11-b42d-00c04fc964ff";
const goodConsent: ConsentSummary = { id: "c1", consent_type: "publication", subject_type: "media", granted: true, guardian_confirmed: false, withdrawn_at: null };

function harness(options: { asset?: Partial<MediaAsset> | null; consent?: ConsentSummary | null; failPublish?: boolean } = {}) {
  const state = {
    sections: new Map<string, SectionRow>(),
    snapshots: new Map<string, SnapshotRow>(),
    published: new Set<string>(),
    audits: [] as { action: string; details: Record<string, unknown> }[],
    nextId: 1,
  };
  const asset = options.asset === null ? null : { id: MEDIA_ID, storage_path: "u/a.png", mime_type: "image/png", alt_text: "A classroom", decorative: false, published: true, consent_record_id: "c1", archived_at: null, ...options.asset } as MediaAsset;
  const deps: SectionDeps = {
    getSection: async (id) => state.sections.get(id) ?? null,
    listRouteSections: async (route) => [...state.sections.values()].filter((row) => row.route === route).sort((x, y) => x.position - y.position),
    upsertDraft: async (row) => {
      const existing = [...state.sections.values()].find((s) => s.route === row.route && s.section_key === row.section_key);
      const id = existing?.id ?? `s${state.nextId++}`;
      state.sections.set(id, { id, ...row });
      return id;
    },
    updatePosition: async (id, position) => { const row = state.sections.get(id); if (!row) return false; row.position = position; return true; },
    getAsset: async () => asset,
    getConsent: async () => (options.consent === undefined ? goodConsent : options.consent),
    publishRpc: async (id) => {
      if (options.failPublish) return false;
      const row = state.sections.get(id)!;
      state.published.add(id);
      state.snapshots.set(`snap-${id}`, { id: `snap-${id}`, section_id: id, content: row.content, position: row.position });
      return true;
    },
    unpublishRpc: async (id) => state.published.delete(id),
    getSnapshot: async (id) => state.snapshots.get(id) ?? null,
    rollbackRpc: async (id) => { const snap = state.snapshots.get(id)!; state.sections.get(snap.section_id)!.content = snap.content; return true; },
    restoreRpc: async (id, publish) => {
      // Mirrors restore_cms_section: restore and publish are one transaction, so a refused publish changes nothing.
      if (publish && options.failPublish) return false;
      const snap = state.snapshots.get(id)!;
      state.sections.get(snap.section_id)!.content = snap.content;
      state.audits.push({ action: "section.restore", details: { snapshot_id: id, published: publish } });
      if (publish) state.published.add(snap.section_id);
      return true;
    },
    audit: async (action, _id, details) => { state.audits.push({ action, details }); return true; },
  };
  return { state, deps };
}

const hero = (overrides: Record<string, unknown> = {}) => ({ ...sectionDefaults.hero, title: "Welcome", ...overrides });

test("registry covers every section type, every public route hero and global header/footer", () => {
  assert.deepEqual([...new Set(sectionRegistry.map((slot) => slot.type))].sort(), [...sectionTypes].sort());
  assert.ok(findSlot("*", "site-header") && findSlot("*", "site-footer"));
  for (const route of ["/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/get-involved", "/volunteer", "/partner", "/contact", "/faq", "/privacy", "/terms", "/accessibility", "/safeguarding"]) {
    assert.ok(findSlot(route, "hero"), `${route} hero`);
  }
  assert.equal(new Set(sectionRegistry.map((slot) => `${slot.route}|${slot.key}`)).size, sectionRegistry.length);
});

test("every section default validates against its own schema", () => {
  for (const type of sectionTypes) assert.equal(validateSectionContent(type, sectionDefaults[type]).ok, true, type);
});

test("schemas reject unsafe links, oversize content and malformed media ids", () => {
  assert.equal(validateSectionContent("cta", { ...sectionDefaults.cta, buttonHref: "javascript:alert(1)" }).ok, false);
  assert.equal(validateSectionContent("cta", { ...sectionDefaults.cta, buttonHref: "//evil.example" }).ok, false);
  assert.equal(validateSectionContent("cta", { ...sectionDefaults.cta, buttonHref: "/donate" }).ok, true);
  assert.equal(validateSectionContent("hero", hero({ title: "x".repeat(161) })).ok, false);
  assert.equal(validateSectionContent("hero", hero({ mediaAssetId: "not-a-uuid" })).ok, false);
  assert.equal(validateSectionContent("media_gallery", { heading: "", items: [{ mediaAssetId: "bad", caption: "" }] }).ok, false);
});

test("invalid stored content falls back to safe defaults", () => {
  const parsed = parseSectionContent("footer", { columns: "nope" });
  assert.equal(parsed.usedFallback, true);
  assert.deepEqual(parsed.content, sectionDefaults.footer);
  assert.equal(parseSectionContent("hero", hero()).usedFallback, false);
});

test("media ids are extracted from hero and gallery content", () => {
  assert.deepEqual(extractMediaIds(hero({ mediaAssetId: MEDIA_ID })), [MEDIA_ID]);
  assert.deepEqual(extractMediaIds({ heading: "", items: [{ mediaAssetId: MEDIA_ID, caption: "" }, { mediaAssetId: MEDIA_ID, caption: "" }] }), [MEDIA_ID]);
  assert.deepEqual(extractMediaIds(sectionDefaults.faq), []);
});

test("draft saves validate, reject unknown slots and are audited", async () => {
  const { deps, state } = harness();
  assert.equal((await saveSectionDraft(deps, { route: "/nope", key: "hero", content: hero() })).ok, false);
  assert.equal((await saveSectionDraft(deps, { route: "/", key: "hero", content: { title: 5 } })).ok, false);
  const saved = await saveSectionDraft(deps, { route: "/", key: "hero", content: hero() });
  assert.equal(saved.ok, true);
  assert.deepEqual(state.audits.map((entry) => entry.action), ["section.save_draft"]);
  assert.equal(state.published.size, 0);
});

test("publishing is blocked when the referenced image lacks verified consent", async () => {
  const content = hero({ mediaAssetId: MEDIA_ID });
  const cases: NonNullable<Parameters<typeof harness>[0]>[] = [
    { consent: null },
    { asset: { consent_record_id: null } },
    { consent: { ...goodConsent, withdrawn_at: "2026-01-01T00:00:00Z" } },
    { consent: { ...goodConsent, granted: false } },
    { consent: { ...goodConsent, subject_type: "child", guardian_confirmed: false } },
    { asset: { published: false } },
    { asset: { alt_text: "", decorative: false } },
    { asset: null },
  ];
  for (const options of cases) {
    const { deps, state } = harness(options);
    await saveSectionDraft(deps, { route: "/", key: "hero", content: options.asset === null ? hero() : content }).then(async () => {
      if (options.asset === null) state.sections.get("s1")!.content = content;
    });
    const result = await publishSection(deps, "s1");
    assert.equal(result.ok, false, JSON.stringify(options));
    assert.equal(state.published.size, 0);
    assert.ok(state.audits.some((entry) => entry.action === "section.publish_blocked"));
  }
});

test("a section with consented media or no media publishes and snapshots", async () => {
  const withMedia = harness({ consent: { ...goodConsent, subject_type: "child", guardian_confirmed: true } });
  await saveSectionDraft(withMedia.deps, { route: "/", key: "hero", content: hero({ mediaAssetId: MEDIA_ID }) });
  assert.equal((await publishSection(withMedia.deps, "s1")).ok, true);
  assert.equal(withMedia.state.snapshots.size, 1);
  const noMedia = harness({ consent: null });
  await saveSectionDraft(noMedia.deps, { route: "/", key: "hero", content: hero() });
  assert.equal((await publishSection(noMedia.deps, "s1")).ok, true);
});

test("a database-level publish refusal is surfaced and nothing is published", async () => {
  const { deps, state } = harness({ failPublish: true });
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero() });
  assert.equal((await publishSection(deps, "s1")).ok, false);
  assert.equal(state.published.size, 0);
});

test("rollback restores a snapshot as a draft without publishing, and republishing re-checks consent", async () => {
  const { deps, state } = harness();
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero({ title: "Version one" }) });
  await publishSection(deps, "s1");
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero({ title: "Version two" }) });
  assert.equal((await rollbackSection(deps, "snap-s1")).ok, true);
  assert.equal((state.sections.get("s1")!.content as { title: string }).title, "Version one");
  assert.equal((await rollbackSection(deps, "missing")).ok, false);
  assert.equal((await unpublishSection(deps, "s1")).ok, true);
  assert.equal(state.published.size, 0);
});

test("rollback refuses snapshots that no longer match the schema", async () => {
  const { deps, state } = harness();
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero() });
  state.snapshots.set("bad", { id: "bad", section_id: "s1", content: { title: 42 }, position: 0 });
  assert.equal((await rollbackSection(deps, "bad")).ok, false);
});

test("reordering updates positions, rejects unsaved or duplicate sections and is audited", async () => {
  const { deps, state } = harness();
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero() });
  await saveSectionDraft(deps, { route: "/", key: "faq", content: sectionDefaults.faq });
  assert.equal((await reorderSections(deps, "/", ["faq", "hero"])).ok, true);
  assert.equal(state.sections.get("s2")!.position, 0);
  assert.equal(state.sections.get("s1")!.position, 1);
  assert.equal((await reorderSections(deps, "/", ["faq", "faq"])).ok, false);
  assert.equal((await reorderSections(deps, "/", ["gallery"])).ok, false);
  assert.ok(state.audits.some((entry) => entry.action === "section.reorder"));
});

test("every registry slot seed validates and header nav defaults match the interactive navigation order", async () => {
  for (const slot of sectionRegistry) assert.equal(validateSectionContent(slot.type, getSlotSeed(slot)).ok, true, `${slot.route}|${slot.key}`);
  const { primaryNavLinks } = await import("../app/lib/nav-links");
  assert.deepEqual(primaryNavLinks.map((item) => item.label), ["Home", "About", "Contact", "Volunteer", "Projects", "Articles", "FAQ"]);
  assert.deepEqual(sectionDefaults.header_nav.links, primaryNavLinks.map((item) => ({ ...item })));
  assert.equal(sectionDefaults.header_nav.ctaLabel, "Donate");
});

test("restore returns a snapshot to draft, or publishes it only when consent still holds, and audits both", async () => {
  const { deps, state } = harness({ consent: { ...goodConsent, subject_type: "child", guardian_confirmed: true } });
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero({ title: "Version one", mediaAssetId: MEDIA_ID }) });
  await publishSection(deps, "s1");
  await unpublishSection(deps, "s1");
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero({ title: "Version two" }) });
  assert.equal((await restoreSection(deps, "snap-s1", false)).ok, true);
  assert.equal((state.sections.get("s1")!.content as { title: string }).title, "Version one");
  assert.equal(state.published.size, 0);
  assert.equal((await restoreSection(deps, "snap-s1", true)).ok, true);
  assert.equal(state.published.size, 1);
  assert.equal(state.audits.filter((entry) => entry.action === "section.restore").length, 2);
  assert.equal((await restoreSection(deps, "missing", true)).ok, false);
});

test("restore-and-publish is blocked, audited and leaves the draft untouched when consent was withdrawn", async () => {
  const { deps, state } = harness();
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero({ title: "Old", mediaAssetId: MEDIA_ID }) });
  await publishSection(deps, "s1");
  await unpublishSection(deps, "s1");
  await saveSectionDraft(deps, { route: "/", key: "hero", content: hero({ title: "Current" }) });
  const withdrawn = harness({ consent: { ...goodConsent, withdrawn_at: "2026-01-01T00:00:00Z" } });
  withdrawn.state.sections = state.sections;
  withdrawn.state.snapshots = state.snapshots;
  const result = await restoreSection(withdrawn.deps, "snap-s1", true);
  assert.equal(result.ok, false);
  assert.equal((state.sections.get("s1")!.content as { title: string }).title, "Current");
  assert.equal(withdrawn.state.published.size, 0);
  assert.ok(withdrawn.state.audits.some((entry) => entry.action === "section.restore_blocked"));
  const draftOnly = await restoreSection(withdrawn.deps, "snap-s1", false);
  assert.equal(draftOnly.ok, true);
});

test("live content shows published copy when present and the built-in fallback otherwise", async () => {
  const { describeLive } = await import("../app/lib/live-content");
  const built = describeLive({ route: "/about", key: "hero", type: "hero" }, null);
  assert.equal(built.source, "built-in");
  assert.ok(built.fields.some((field) => field.value === "Empowering Every Voice | Chromosome 21 Down Syndrome Care Foundation"));
  const live = describeLive({ route: "/about", key: "hero", type: "hero" }, hero({ title: "Published title" }));
  assert.equal(live.source, "published");
  assert.ok(live.fields.some((field) => field.value === "Published title"));
  assert.equal(describeLive({ route: "/faq", key: "faq", type: "faq" }, null).source, "none");
  assert.match(describeLive({ route: "*", key: "site-header", type: "header_nav" }, null).gap ?? "", /live website menu is still built in/);
  for (const slot of sectionRegistry.filter((item) => item.type === "hero")) assert.notEqual(describeLive(slot, null).source, "none", slot.route);
});

import { parseYouTubeId } from "../app/lib/youtube";
import { sectionSchemas as videoSchemas } from "../app/lib/cms-sections";

test("YouTube links parse to video ids and reject unsafe URLs", () => {
  assert.equal(parseYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(parseYouTubeId("https://youtu.be/dQw4w9WgXcQ?t=5"), "dQw4w9WgXcQ");
  assert.equal(parseYouTubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(parseYouTubeId("http://www.youtube.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseYouTubeId("https://evil.example/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseYouTubeId("javascript:alert(1)"), null);
  assert.equal(videoSchemas.video.safeParse({ heading: "", caption: "", mediaAssetId: "", youtubeUrl: "https://example.com/x" }).success, false);
  assert.equal(videoSchemas.video.safeParse({ heading: "", caption: "", mediaAssetId: "", youtubeUrl: "" }).success, true);
});
