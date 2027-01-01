import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { SearchResultLink } from "@/components/SearchResults";
import { getSearchIndex } from "@/lib/search-data.server";
import { quickLinks, searchIndex, type SearchCategory } from "@/lib/search";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";
import { pageHeading, pageMain } from "@/lib/page-classes";

const filters: { label: string; value: string; categories?: SearchCategory[] }[] = [
  { label: "All", value: "all" }, { label: "Pages", value: "pages", categories: ["Page", "Donate & Support", "Get Involved"] },
  { label: "Projects", value: "projects", categories: ["Project"] }, { label: "Articles", value: "articles", categories: ["Article"] },
  { label: "FAQs", value: "faqs", categories: ["FAQ"] },
];
type Props = { searchParams: Promise<{ q?: string; category?: string }> };
export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const filter = filters.find((item) => item.value === params.category) ?? filters[0];
  const matches = query ? searchIndex(await getSearchIndex(), query) : [];
  const visible = filter.categories ? matches.filter((item) => filter.categories?.includes(item.category)) : matches;
  return <SiteFrame><main id="main-content" className={pageMain}><div className={pageHeading}><p className={eyebrow}>Find information</p><h1>Search Chromosome 21 Down Syndrome Care Foundation</h1><form action="/search" className="mt-5 flex flex-wrap items-end gap-3"><div className="min-w-0 flex-1 basis-56"><label htmlFor="search-query" className="mb-1 block font-bold">Search terms</label><input id="search-query" name="q" type="search" maxLength={120} defaultValue={query} /></div><button className={buttonClass("primary")}>Search</button></form></div>
    {query && <><nav aria-label="Filter search results" className="mb-5 flex flex-wrap gap-2">{filters.map((item) => <Link key={item.value} href={`/search?q=${encodeURIComponent(query)}&category=${item.value}`} aria-current={filter.value === item.value ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full border border-(--line) px-4 font-bold text-(--ink) no-underline ${filter.value === item.value ? "bg-(--gold-tint)" : "bg-(--surface-soft)"}`}>{item.label}</Link>)}</nav><p>{visible.length} result{visible.length === 1 ? "" : "s"} for “{query}”</p>{!visible.length && filter.value !== "all" && <p className="mt-2">No results in {filter.label}. Try <Link href={`/search?q=${encodeURIComponent(query)}&category=all`} className="font-bold underline">All</Link> or choose a suggested page below.</p>}{visible.length > 0 && <div className="grid max-w-3xl gap-3 pb-24">{visible.map((item, index) => <SearchResultLink key={`${item.href}-${item.title}-${index}`} result={item} query={query} />)}</div>}</>}
    {(!query || !visible.length) && <section className="mt-6"><h2 className="text-xl">{query ? "Try a suggested page" : "Quick navigation"}</h2><div className="flex flex-wrap gap-2">{quickLinks.map((link) => <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center rounded-full border border-(--line) bg-(--surface-soft) px-4 font-bold text-(--ink) no-underline hover:underline">{link.title}</Link>)}</div></section>}
  </main></SiteFrame>;
}
