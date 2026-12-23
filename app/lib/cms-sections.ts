import { z } from "zod";
import { parseYouTubeId, youTubeUrlMessage } from "./youtube";
import { navCta, primaryNavLinks } from "./nav-links";

export const sectionTypes = ["header_nav", "hero", "content_block", "media_gallery", "cta", "faq", "footer", "video"] as const;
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
  video: z.object({
    heading: text(160), caption: text(300), mediaAssetId: mediaId,
    youtubeUrl: text(300).refine((value) => value === "" || parseYouTubeId(value) !== null, youTubeUrlMessage),
  }),
  footer: z.object({ tagline: text(200), columns: z.array(z.object({ heading: text(60).min(1), links: z.array(link).max(8) })).max(4) }),
} satisfies Record<SectionType, z.ZodType>;

export type SectionContent<T extends SectionType = SectionType> = z.infer<(typeof sectionSchemas)[T]>;

const emptyLink = { label: "", href: "" };

// Fallbacks never invent facts: text-bearing defaults are empty so built-in page copy is used, while nav/footer mirror the existing site frame.
export const sectionDefaults: { [T in SectionType]: SectionContent<T> } = {
  header_nav: {
    links: primaryNavLinks.map((item) => ({ ...item })),
    ctaLabel: navCta.label, ctaHref: navCta.href,
  },
  hero: { eyebrow: "", title: "", description: "", primaryCta: emptyLink, secondaryCta: emptyLink, mediaAssetId: "" },
  content_block: { heading: "", body: "" },
  media_gallery: { heading: "", items: [] },
  cta: { heading: "", body: "", buttonLabel: "", buttonHref: "" },
  faq: { heading: "", items: [] },
  video: { heading: "", youtubeUrl: "", caption: "", mediaAssetId: "" },
  footer: {
    tagline: "Every ability deserves opportunity.",
    columns: [
      { heading: "Explore", links: [{ label: "Home", href: "/" }, { label: "About", href: "/about" }, { label: "Projects", href: "/programs" }, { label: "Articles", href: "/stories" }, { label: "Resources", href: "/resources" }] },
      { heading: "Get Involved", links: [{ label: "Volunteer", href: "/volunteer" }, { label: "Donate", href: "/donate" }, { label: "FAQ", href: "/faq" }, { label: "Contact", href: "/contact" }] },
      { heading: "Stay Connected", links: [] },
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
  "/about": [{ key: "story", type: "content_block", label: "About content" }, { key: "video", type: "video", label: "About video (YouTube)" }, { key: "gallery", type: "media_gallery", label: "About gallery" }],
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

const heroSeed = (fields: Partial<SectionContent<"hero">>): SectionContent<"hero"> => ({ ...structuredClone(sectionDefaults.hero), ...fields });

// Editor starting drafts only: they are never published automatically and are never used as public fallbacks.
// Sourced from the legacy site and cleaned of typos; see docs/copy-audit.md. Held blocks (testimonials, volunteer bios, figures) are deliberately absent.
const slotSeeds: Record<string, SectionContent> = {
  "/|hero": heroSeed({ title: "Every Ability Deserves Opportunity", description: "Join the movement for compassionate inclusion." }),
  "/|highlights": { heading: "Change the world", body: "Join us in our mission to empower individuals with Down syndrome and promote acceptance, understanding, and love." },
  "/programs|hero": heroSeed({ title: "Transforming Ideas into Impactful Projects", description: "Innovative Solutions for Community" }),
  "/about|hero": heroSeed({ title: "About us", description: "We are a nonprofit organization dedicated to uplifting individuals with Down syndrome through education, advocacy, and community support." }),
  "/about|story": {
    heading: "Empowering every voice | Chromosome 21 Down Syndrome Care Foundation",
    body: [
      "We are a nonprofit organization dedicated to uplifting individuals with Down syndrome through education, advocacy, and community support.",
      "At Chromosome 21 Down Syndrome Care Foundation, we believe that every person deserves dignity, opportunity, and a voice that is heard. Our mission is to foster inclusion, celebrate abilities, and build a world where differences are embraced, not just accepted.",
      "Through outreach programs, family support, and awareness campaigns, we stand beside individuals with Down syndrome and their families, amplifying their strengths and advocating for their rights.",
      "Whether you are a parent, educator, ally, or advocate, there is a place for you here.",
    ].join("\n\n"),
  },
  "/contact|hero": heroSeed({ title: "Contact Us Today!", description: "Help us change a life today!" }),
  "/volunteer|hero": heroSeed({ title: "Changing Lives: The Impact Of Our Charity Work", description: "Join us in making a difference! Fill out the form below to express your interest in volunteering with us." }),
  "/faq|hero": heroSeed({ title: "Frequently Asked Questions", description: "Get clarity on how to volunteer, donate, or partner with us." }),
  "/donate|support-cta": { heading: "Make a difference", body: "Your generous donation helps us continue our mission and create positive change.", buttonLabel: "", buttonHref: "" },
  "/get-involved|cta": { heading: "Join us in creating a more inclusive tomorrow", body: "", buttonLabel: "Volunteer", buttonHref: "/volunteer" },
};

export function getSlotSeed(slot: Pick<SectionSlot, "route" | "key" | "type">): SectionContent {
  return structuredClone(slotSeeds[`${slot.route}|${slot.key}`] ?? sectionDefaults[slot.type]);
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
