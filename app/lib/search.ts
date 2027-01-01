import { fixedHeroCopy, pageCopy } from "./content";

export type SearchCategory = "Page" | "Donate & Support" | "Project" | "Article" | "FAQ" | "Get Involved";
export type SearchEntry = { title: string; description: string; href: string; category: SearchCategory; keywords?: string; heading?: string; body?: string; isCorePage?: boolean };
export type SearchResult = SearchEntry & { excerpt: string };
export type SearchFilter = "all" | "pages" | "projects" | "articles" | "faqs";

export function matchesSearchFilter(result: SearchResult, filter: SearchFilter): boolean {
  switch (filter) {
    case "all": return true;
    case "pages": return Boolean(result.isCorePage) || ["Page", "Donate & Support", "Get Involved"].includes(result.category);
    case "projects": return result.category === "Project";
    case "articles": return result.category === "Article";
    case "faqs": return result.category === "FAQ";
  }
}

export const quickLinks = [
  { title: "Donate", href: "/donate" },
  { title: "Volunteer", href: "/volunteer" },
  { title: "Our Projects", href: "/programs" },
  { title: "Articles", href: "/stories" },
  { title: "FAQs", href: "/faq" },
  { title: "Contact Us", href: "/contact" },
];

const core: SearchEntry[] = [
  { title: "Home", href: "/", description: fixedHeroCopy["/"].description, category: "Page", keywords: "home foundation" },
  { title: "About Us", href: "/about", description: pageCopy.about.description, category: "Page", keywords: "about mission story governance" },
  { title: "Donate / Support Us", href: "/donate", description: fixedHeroCopy["/donate"].description, category: "Donate & Support", keywords: "donate donation support give giving fundraise fundraising contribution" },
  { title: "Volunteer", href: "/volunteer", description: fixedHeroCopy["/volunteer"].description, category: "Get Involved", keywords: "volunteer volunteering" },
  { title: "Projects & Programmes", href: "/programs", description: fixedHeroCopy["/programs"].description, category: "Project", keywords: "projects programs programmes" },
  { title: "Articles & Stories", href: "/stories", description: fixedHeroCopy["/stories"].description, category: "Article", keywords: "articles stories news" },
  { title: "Frequently Asked Questions", href: "/faq", description: fixedHeroCopy["/faq"].description, category: "FAQ", keywords: "faq faqs questions help answers" },
  { title: "Contact Us", href: "/contact", description: pageCopy.contact.description, category: "Page", keywords: "contact enquiry message" },
  { title: "Events", href: "/events", description: fixedHeroCopy["/events"].description, category: "Page" },
  ...["resources", "get-involved", "partner", "privacy", "terms", "accessibility", "safeguarding"].map((slug): SearchEntry => ({
    title: pageCopy[slug].title, description: `${pageCopy[slug].eyebrow}: ${pageCopy[slug].description}`, href: `/${slug}`,
    category: slug === "get-involved" || slug === "partner" ? "Get Involved" : "Page",
    keywords: slug === "privacy" || slug === "terms" ? "policy policies" : slug.replaceAll("-", " "),
    heading: pageCopy[slug].points?.join(" "),
  })),
];

export function isPublicSearchHref(href: string): boolean {
  return /^\/(?!\/)[a-zA-Z0-9/_-]*(?:#[a-zA-Z0-9_-]+)?$/.test(href) && !/^\/admin(?:\/|#|$)/i.test(href);
}

export function buildSearchIndex(published: SearchEntry[] = []): SearchEntry[] {
  return [...core.map((entry) => ({ ...entry, isCorePage: true })), ...published].filter((entry) => isPublicSearchHref(entry.href) && entry.title.trim().length > 0);
}

export function onlyPublished<T extends { status: string }>(records: T[]): T[] {
  return records.filter((record) => record.status === "published");
}

export function searchIndex(index: SearchEntry[], query: string): SearchResult[] {
  const term = query.trim().toLocaleLowerCase();
  if (!term) return [];
  return index.flatMap((item) => {
    if (!isPublicSearchHref(item.href)) return [];
    const title = item.title.toLocaleLowerCase();
    const keywords = (item.keywords ?? "").toLocaleLowerCase();
    const heading = (item.heading ?? "").toLocaleLowerCase();
    const body = `${item.description} ${item.body ?? ""}`.replace(/\s+/g, " ").trim();
    const lowerBody = body.toLocaleLowerCase();
    const route = item.href.toLocaleLowerCase();
    const score = title === term ? 0 : title.includes(term) || keywords.split(/\s+/).includes(term) ? 1 : keywords.includes(term) || (route !== "/" && route.includes(term)) ? 2 : heading.includes(term) ? 3 : lowerBody.includes(term) ? 4 : -1;
    if (score < 0) return [];
    const offset = lowerBody.indexOf(term);
    const start = offset > 70 ? offset - 70 : 0;
    const excerpt = `${start ? "…" : ""}${body.slice(start, start + 180)}${body.length > start + 180 ? "…" : ""}`;
    return [{ ...item, excerpt, score }];
  }).sort((a, b) => a.score - b.score || a.title.localeCompare(b.title))
    .map(({ title, description, href, category, excerpt, isCorePage }) => ({ title, description, href, category, excerpt, isCorePage }));
}
