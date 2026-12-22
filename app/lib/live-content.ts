import { fixedHeroCopy, pageCopy } from "./content";
import { sectionDefaults, type SectionSlot } from "./cms-sections";
import { navCta, primaryNavLinks } from "./nav-links";

export type LiveField = { label: string; value: string };
export type LiveContent = {
  source: "published" | "built-in" | "none";
  heading: string;
  fields: LiveField[];
  gap?: string;
};

const fieldLabel = (name: string) => name.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

// Flattens section content into readable label/value rows for the admin "live now" panel.
export function describeContent(content: unknown): LiveField[] {
  const fields: LiveField[] = [];
  const walk = (value: unknown, label: string) => {
    if (value == null || value === "") return;
    if (Array.isArray(value)) { value.forEach((item, index) => walk(item, `${label} ${index + 1}`)); return; }
    if (typeof value === "object") { for (const [key, inner] of Object.entries(value)) walk(inner, `${label} ${fieldLabel(key)}`.trim()); return; }
    fields.push({ label, value: String(value) });
  };
  for (const [key, value] of Object.entries((content ?? {}) as Record<string, unknown>)) walk(value, fieldLabel(key));
  return fields;
}

// Known gaps between the CMS registry and hard-coded components; surfaced to editors and mirrored in docs/cms-guide.md.
export function parityGap(slot: Pick<SectionSlot, "route" | "key" | "type">): string | undefined {
  if (slot.type === "header_nav") return "Parity gap: the interactive header reads the built-in list in app/lib/nav-links.ts. A published header section is stored and previewed but does not change the live header yet.";
  if (slot.type === "hero" && slot.route === "/") return "Home hero title and description are overridden by this section; the eyebrow, buttons and media are built into the page.";
  if (slot.type === "hero") return "Only the hero title and description are applied; the eyebrow, buttons and media remain built into the page template.";
  return undefined;
}

// What visitors see for a slot today: the published copy, otherwise the built-in fallback.
export function describeLive(slot: Pick<SectionSlot, "route" | "key" | "type">, published: unknown | null): LiveContent {
  const gap = parityGap(slot);
  if (published != null) return { source: "published", heading: "Published (live now)", fields: describeContent(published), gap };
  if (slot.type === "hero") {
    const path = slot.route.replace(/^\//, "");
    const fallback = fixedHeroCopy[slot.route] ?? (pageCopy[path] ? { title: pageCopy[path].title, description: pageCopy[path].description } : undefined);
    if (fallback) return { source: "built-in", heading: "Built-in page copy (nothing published)", fields: [{ label: "Title", value: fallback.title }, { label: "Description", value: fallback.description }], gap };
  }
  if (slot.type === "header_nav") {
    return { source: "built-in", heading: "Built-in navigation (nothing published)", gap, fields: [...primaryNavLinks.map((link) => ({ label: link.label, value: link.href })), { label: `${navCta.label} button`, value: navCta.href }] };
  }
  if (slot.type === "footer") {
    return { source: "built-in", heading: "Built-in footer (nothing published)", gap, fields: [{ label: "Tagline", value: sectionDefaults.footer.tagline }, ...sectionDefaults.footer.columns.flatMap((column) => column.links.map((link) => ({ label: `${column.heading}: ${link.label}`, value: link.href })))] };
  }
  return { source: "none", heading: "Nothing published", fields: [], gap: gap ?? "No built-in content for this slot: the page renders nothing here until a section is published." };
}
