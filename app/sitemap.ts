import type { MetadataRoute } from "next";
import { listEvents, listPrograms, listResources, listStories } from "@/lib/public-content";
import { createStaticSitemapEntries } from "@/lib/public-metadata";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://c21downsyndromcares.org";
  const [programs, stories, events, resources] = await Promise.all([listPrograms(), listStories(), listEvents(), listResources()]);
  return [
    ...createStaticSitemapEntries(siteUrl),
    ...programs.map(({ slug }) => ({ url: `${siteUrl}/programs/${slug}` })),
    ...stories.map(({ slug }) => ({ url: `${siteUrl}/stories/${slug}` })),
    ...events.map(({ slug }) => ({ url: `${siteUrl}/events/${slug}` })),
    ...resources.map(({ slug }) => ({ url: `${siteUrl}/resources/${slug}` })),
  ];
}
