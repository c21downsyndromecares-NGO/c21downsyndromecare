import Link from "next/link";
import { SiteFrame } from "@/components/SiteFrame";
import { pageCopy } from "@/lib/content";
import { listEvents, listPrograms, listResources, listStories } from "@/lib/public-content";
import { buttonClass } from "@/lib/button-classes";
import { eyebrow } from "@/lib/ui-classes";
import { badge, cardGrid, contentCard, pageHeading, pageMain, searchPanel, textLink } from "@/lib/page-classes";

type Props = { searchParams: Promise<{ q?: string }> };
export default async function SearchPage({ searchParams }: Props) {
  const query = (await searchParams).q?.trim().slice(0, 120) ?? "";
  const [programs, stories, events, resources] = await Promise.all([listPrograms(), listStories(), listEvents(), listResources()]);
  const candidates = [
    ...programs.map((item) => ({ title: item.title, description: item.summary || item.description, category: item.category, href: `/programs/${item.slug}` })),
    ...stories.map((item) => ({ title: item.title, description: item.summary, category: item.category, href: `/stories/${item.slug}` })),
    ...events.map((item) => ({ title: item.title, description: item.description, category: item.category, href: `/events/${item.slug}` })),
    ...resources.map((item) => ({ title: item.title, description: item.summary, category: "Resource", href: `/resources/${item.slug}` })),
    ...Object.entries(pageCopy).map(([slug, item]) => ({ title: item.title, description: item.description, category: "Information", href: `/${slug}` })),
  ];
  const matches = query ? candidates.filter((item) => `${item.title} ${item.description} ${item.category}`.toLowerCase().includes(query.toLowerCase())) : [];
  return <SiteFrame><main id="main" className={pageMain}><div className={pageHeading}><p className={eyebrow}>Find information</p><h1>Search Chromosome 21 Down Syndrome Care Foundation</h1><form className={`${searchPanel}`} action="/search"><label htmlFor="search-query">Search terms</label><input id="search-query" name="q" type="search" defaultValue={query} /><button className={buttonClass("primary")}>Search</button></form></div>{query ? <><p>{matches.length} result{matches.length === 1 ? "" : "s"} for “{query}”</p><div className={cardGrid}>{matches.map((item) => <article className={contentCard} key={item.href}><span className={badge}>{item.category}</span><h2>{item.title}</h2><p>{item.description}</p><Link className={textLink} href={item.href}>Open page →</Link></article>)}</div></> : <p>Enter a word or phrase to find programmes, stories, events and information.</p>}</main></SiteFrame>;
}
