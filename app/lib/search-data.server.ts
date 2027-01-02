import "server-only";
import { z } from "zod";
import { findSlot, parseSectionContent, publicRoutes, sectionTypes, type SectionContent, type SectionType } from "./cms-sections";
import { getPublishedSetting, listEvents, listPrograms, listResources, listStories } from "./public-content";
import { homepageSettingsSchema } from "./homepage-settings";
import { buildSearchIndex, isPublicSearchHref, onlyPublished, type SearchEntry } from "./search";
import { createSupabaseServerClient } from "./supabase/server";

export async function getSearchIndex(): Promise<SearchEntry[]> {
  const [programs, stories, events, resources, faqs, homepage, supabase] = await Promise.all([
    listPrograms(), listStories(), listEvents(), listResources(), getPublishedSetting("faqs"), getPublishedSetting("homepage"), createSupabaseServerClient(),
  ]);
  const entries: SearchEntry[] = [
    ...programs.map((item): SearchEntry => ({ title: item.title, description: item.summary, body: item.description, href: `/programs/${item.slug}`, category: "Project" })),
    ...stories.map((item): SearchEntry => ({ title: item.title, description: item.summary, body: item.body, href: `/stories/${item.slug}`, category: "Article" })),
    ...events.map((item): SearchEntry => ({ title: item.title, description: item.description, href: `/events/${item.slug}`, category: "Page" })),
    ...resources.map((item): SearchEntry => ({ title: item.title, description: item.summary, body: item.body, href: `/resources/${item.slug}`, category: "Page" })),
  ];
  const faqSchema = z.object({ items: z.array(z.object({ question: z.string().min(1).max(250), answer: z.string().min(1).max(1000) })).max(30) });
  if (faqs != null) {
    const parsed = faqSchema.safeParse(faqs);
    if (!parsed.success) throw new Error("Published FAQ content is invalid and requires administrator review.");
    entries.push(...parsed.data.items.map((item): SearchEntry => ({ title: item.question, description: item.answer, href: "/faq", category: "FAQ" })));
  }
  if (homepage != null) {
    const parsed = homepageSettingsSchema.safeParse(homepage);
    if (!parsed.success) throw new Error("Published homepage content is invalid and requires administrator review.");
    const item = parsed.data;
    for (const [title, description] of [
      [item.heroTitle, item.heroDescription], [item.missionTitle ?? "Areas we focus on", item.missionDescription],
      [item.familyTitle ?? "Family information", item.familyDescription], [item.storiesTitle, ""], [item.eventsTitle, ""],
      ...((item.focusAreas ?? []).map((area) => [area.title, area.description])),
    ]) {
      if (title) entries.push({ title, description: description ?? "", href: "/", category: "Page" });
    }
    entries.push(...(item.faqItems ?? []).map((faq): SearchEntry => ({ title: faq.question, description: faq.answer, href: "/", category: "FAQ" })));
  }
  if (!supabase) return buildSearchIndex(entries);

  const [pagesResult, slotsResult] = await Promise.all([
    supabase.from("cms_pages").select("id,slug,title,description,status").eq("status", "published"),
    supabase.from("cms_published_sections").select("route,section_key,section_type,content"),
  ]);
  if (pagesResult.error || slotsResult.error) throw new Error("Published search content could not be loaded.");
  const pages = onlyPublished(pagesResult.data ?? []).filter((page) => isPublicSearchHref(`/${page.slug}`) && !/^(?:admin|api|search|donate|programs|stories|events|faq|projects|resources)(?:\/|$)/i.test(page.slug));
  if (pages.length) {
    const { data: sections, error } = await supabase.from("cms_sections").select("page_id,heading,body").in("page_id", pages.map((page) => page.id));
    if (error) throw new Error("Published search page sections could not be loaded.");
    for (const page of pages) {
      const pageSections = (sections ?? []).filter((section) => section.page_id === page.id);
      entries.push({ title: page.title, description: page.description, heading: pageSections.map((section) => section.heading ?? "").join(" "), body: pageSections.map((section) => section.body).join(" "), href: `/${page.slug}`, category: "Page" });
    }
  }
  for (const row of slotsResult.data ?? []) {
    const type = row.section_type as SectionType;
    const slot = findSlot(row.route, row.section_key);
    if (!publicRoutes.some((route) => route === row.route) || !sectionTypes.includes(type) || slot?.type !== type) continue;
    if (row.route === "/about" && type !== "hero" && row.section_key !== "video") continue;
    const parsed = parseSectionContent(type, row.content);
    if (parsed.usedFallback) continue;
    if (type === "hero") {
      const content = parsed.content as SectionContent<"hero">;
      if (content.title || content.description) entries.push({ title: content.title || slot.label, description: content.description, href: row.route, category: "Page" });
    } else if (type === "content_block" || type === "cta") {
      const content = parsed.content as SectionContent<"content_block">;
      if (content.heading || content.body) entries.push({ title: content.heading || slot.label, description: content.body, href: row.route, category: "Page" });
    } else if (type === "faq") {
      const content = parsed.content as SectionContent<"faq">;
      if (content.heading) entries.push({ title: content.heading, description: "", href: row.route, category: "FAQ" });
      entries.push(...content.items.map((item): SearchEntry => ({ title: item.question, description: item.answer, href: row.route, category: "FAQ" })));
    } else if (type === "media_gallery") {
      const content = parsed.content as SectionContent<"media_gallery">;
      if (content.heading) entries.push({ title: content.heading, description: "", href: row.route, category: "Page" });
    } else if (type === "video") {
      const content = parsed.content as SectionContent<"video">;
      if (content.heading || content.caption) entries.push({ title: content.heading || slot.label, description: content.caption, href: row.route, category: "Page" });
    }
  }
  return buildSearchIndex(entries);
}
