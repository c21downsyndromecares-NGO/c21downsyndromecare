import type { MetadataRoute } from "next";
import { listEvents, listPrograms, listResources, listStories } from "@/lib/public-content";
import { createStaticSitemapEntries } from "@/lib/public-metadata";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const [programs, stories, events, resources] = await Promise.all([listPrograms(), listStories(), listEvents(), listResources()]);
  return [
    ...createStaticSitemapEntries(siteUrl),
    ...programs.map(({ slug }) => ({ url: `${siteUrl}/programs/${slug}` })),
    ...stories.map(({ slug }) => ({ url: `${siteUrl}/stories/${slug}` })),
    ...events.map(({ slug }) => ({ url: `${siteUrl}/events/${slug}` })),
    ...resources.map(({ slug }) => ({ url: `${siteUrl}/resources/${slug}` })),
  ];
}
