import type { MetadataRoute } from "next";
import { listEvents, listPrograms, listResources, listStories } from "@/lib/public-content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://c21downsyndromcares.org";
  const routes = ["/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/get-involved", "/volunteer", "/partner", "/contact", "/faq", "/privacy", "/terms", "/accessibility", "/safeguarding"];
  const [programs, stories, events, resources] = await Promise.all([listPrograms(), listStories(), listEvents(), listResources()]);
  return [
    ...routes.map((route) => ({ url: `${siteUrl}${route}` })),
    ...programs.map(({ slug }) => ({ url: `${siteUrl}/programs/${slug}` })),
    ...stories.map(({ slug }) => ({ url: `${siteUrl}/stories/${slug}` })),
    ...events.map(({ slug }) => ({ url: `${siteUrl}/events/${slug}` })),
    ...resources.map(({ slug }) => ({ url: `${siteUrl}/resources/${slug}` })),
  ];
}
