import type { MetadataRoute } from "next";

export const staticPublicRoutes = [
  "/", "/about", "/programs", "/donate", "/stories", "/events", "/resources", "/get-involved", "/search",
  "/volunteer", "/partner", "/contact", "/faq", "/privacy", "/terms", "/accessibility", "/safeguarding",
  "/donate/callback", "/donate/verify",
] as const;

export function createRobotsMetadata(siteUrl: string): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] }],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}

export function createStaticSitemapEntries(siteUrl: string): MetadataRoute.Sitemap {
  return staticPublicRoutes.map((route) => ({ url: `${siteUrl}${route}` }));
}
