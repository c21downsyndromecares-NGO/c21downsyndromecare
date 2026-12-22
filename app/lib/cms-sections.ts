import { z } from "zod";

export const sectionTypes = ["header_nav", "hero", "content_block", "media_gallery", "cta", "faq", "footer"] as const;
export type SectionType = (typeof sectionTypes)[number];

const text = (max: number) => z.string().trim().max(max);
// Internal paths or https URLs only; blocks javascript:, data: and protocol-relative links.
const href = z.string().trim().max(300).regex(/^(\/(?!\/)[A-Za-z0-9\-._~/#?=&%]*|https:\/\/[^\s<>"']+)$/, "Use an internal path or an https link.");
const link = z.object({ label: text(60).min(1), href });
const optionalLink = z.object({ label: text(60), href: z.union([href, z.literal("")]) });
const mediaId = z.union([z.uuid(), z.literal("")]).optional();

export const sectionSchemas = {
  header_nav: z.object({ links: z.array(link).max(8), ctaLabel: text(40), ctaHref: z.union([href, z.literal("")]) }),
  hero: z.object({ eyebrow: text(80), title: text(160), description: text(1000), primaryCta: optionalLink, secondaryCta: optionalLink, mediaAssetId: mediaId }),
  content_block: z.object({ heading: text(160), body: text(4000) }),
  media_gallery: z.object({ heading: text(160), items: z.array(z.object({ mediaAssetId: z.uuid(), caption: text(300) })).max(12) }),
  cta: z.object({ heading: text(160), body: text(600), buttonLabel: text(60), buttonHref: z.union([href, z.literal("")]) }),
  faq: z.object({ heading: text(160), items: z.array(z.object({ question: text(250).min(1), answer: text(1000).min(1) })).max(30) }),
  footer: z.object({ tagline: text(200), columns: z.array(z.object({ heading: text(60).min(1), links: z.array(link).max(8) })).max(4) }),
} satisfies Record<SectionType, z.ZodType>;

export type SectionContent<T extends SectionType = SectionType> = z.infer<(typeof sectionSchemas)[T]>;

const emptyLink = { label: "", href: "" };

// Fallbacks never invent facts: text-bearing defaults are empty so built-in page copy is used, while nav/footer mirror the existing site frame.
export const sectionDefaults: { [T in SectionType]: SectionContent<T> } = {
  header_nav: {
    links: [{ label: "About", href: "/about" }, { label: "Programs", href: "/programs" }, { label: "Stories", href: "/stories" }, { label: "Events", href: "/events" }, { label: "Resources", href: "/resources" }, { label: "Contact", href: "/contact" }],
    ctaLabel: "Donate", ctaHref: "/donate",
  },
  hero: { eyebrow: "", title: "", description: "", primaryCta: emptyLink, secondaryCta: emptyLink, mediaAssetId: "" },
  content_block: { heading: "", body: "" },
  media_gallery: { heading: "", items: [] },
  cta: { heading: "", body: "", buttonLabel: "", buttonHref: "" },
  faq: { heading: "", items: [] },
  footer: {
    tagline: "Every ability deserves opportunity.",
    columns: [
      { heading: "Explore", links: [{ label: "About", href: "/about" }, { label: "Programs", href: "/programs" }, { label: "Stories", href: "/stories" }, { label: "Events", href: "/events" }] },
      { heading: "Get involved", links: [{ label: "Volunteer", href: "/volunteer" }, { label: "Partner with us", href: "/partner" }, { label: "Donate", href: "/donate" }, { label: "Contact", href: "/contact" }] },
      { heading: "Policies", links: [{ label: "Privacy notice", href: "/privacy" }, { label: "Terms", href: "/terms" }, { label: "Accessibility", href: "/accessibility" }, { label: "Safeguarding", href: "/safeguarding" }] },
    ],
  },
};

export type SectionSlot = { route: string; key: string; type: SectionType; label: string };

export const globalRoute = "*";
export const publicRoutes = [
  "/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/get-involved", "/volunteer",
  "/partner", "/contact", "/faq", "/privacy", "/terms", "/accessibility", "/safeguarding",
] as const;

const extraSections: Record<string, { key: string; type: SectionType; label: string }[]> = {
  "/": [
    { key: "highlights", type: "content_block", label: "Mission highlights" },
    { key: "gallery", type: "media_gallery", label: "Community gallery" },
    { key: "faq", type: "faq", label: "Home FAQs" },
    { key: "support-cta", type: "cta", label: "Support call to action" },
  ],
  "/about": [{ key: "story", type: "content_block", label: "About content" }, { key: "gallery", type: "media_gallery", label: "About gallery" }],
  "/programs": [{ key: "intro", type: "content_block", label: "Programmes introduction" }],
  "/donate": [{ key: "support-cta", type: "cta", label: "Donation call to action" }],
  "/get-involved": [{ key: "ways", type: "content_block", label: "Ways to support" }, { key: "cta", type: "cta", label: "Get involved call to action" }],
  "/faq": [{ key: "faq", type: "faq", label: "Frequently asked questions" }],
};

export const sectionRegistry: readonly SectionSlot[] = [
  { route: globalRoute, key: "site-header", type: "header_nav", label: "Header and navigation" },
  ...publicRoutes.flatMap((route) => [
    { route, key: "hero", type: "hero" as const, label: "Hero" },
    ...(extraSections[route] ?? []).map((section) => ({ route, ...section })),
  ]),
  { route: globalRoute, key: "site-footer", type: "footer", label: "Footer" },
];

export function findSlot(route: string, key: string): SectionSlot | undefined {
  return sectionRegistry.find((slot) => slot.route === route && slot.key === key);
}

export type ParsedSection = { content: SectionContent; usedFallback: boolean };

// Invalid or missing stored content falls back to safe defaults so one bad record cannot break a public page.
export function parseSectionContent(type: SectionType, raw: unknown): ParsedSection {
  const parsed = sectionSchemas[type].safeParse(raw);
  if (parsed.success) return { content: parsed.data as SectionContent, usedFallback: false };
  return { content: structuredClone(sectionDefaults[type]) as SectionContent, usedFallback: true };
}

export function validateSectionContent(type: SectionType, raw: unknown): { ok: true; content: SectionContent } | { ok: false; error: string } {
  const parsed = sectionSchemas[type].safeParse(raw);
  if (parsed.success) return { ok: true, content: parsed.data as SectionContent };
  const issue = parsed.error.issues[0];
  return { ok: false, error: `${issue.path.join(".") || "content"}: ${issue.message}` };
}

// Mirrors public.cms_section_media_ids in migration 202612220004.
export function extractMediaIds(content: unknown): string[] {
  const record = (content ?? {}) as { mediaAssetId?: unknown; items?: unknown };
  const ids = new Set<string>();
  if (typeof record.mediaAssetId === "string" && record.mediaAssetId) ids.add(record.mediaAssetId);
  if (Array.isArray(record.items)) {
    for (const item of record.items) {
      const id = (item as { mediaAssetId?: unknown })?.mediaAssetId;
      if (typeof id === "string" && id) ids.add(id);
    }
  }
  return [...ids];
}
