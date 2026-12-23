// Testing fallback until the production domain is bought. Set NEXT_PUBLIC_SITE_URL on any host to override.
export const fallbackSiteUrl = "https://c21downsyndromecare.netlify.app";

// Host-agnostic: explicit setting first, then common platform-provided URLs, then the testing fallback.
export function getSiteUrl(): string {
  const env = process.env;
  const candidate = env.NEXT_PUBLIC_SITE_URL
    || env.URL // Netlify
    || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "")
    || env.RENDER_EXTERNAL_URL
    || (env.CF_PAGES_URL ?? "");
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" || url.hostname === "localhost" ? url.origin : fallbackSiteUrl;
  } catch { return fallbackSiteUrl; }
}
