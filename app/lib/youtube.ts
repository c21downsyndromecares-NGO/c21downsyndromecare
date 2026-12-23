const idPattern = /^[A-Za-z0-9_-]{11}$/;

// Accepts watch, youtu.be, embed and shorts links over https and returns the 11-character video id.
export function parseYouTubeId(raw: string): string | null {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [first, second] = url.pathname.split("/").filter(Boolean);
    if (first === "watch") id = url.searchParams.get("v");
    else if (first === "embed" || first === "shorts" || first === "live") id = second ?? null;
  }
  return id && idPattern.test(id) ? id : null;
}

export const youTubeUrlMessage = "Use a https YouTube link such as https://www.youtube.com/watch?v=VIDEOID or https://youtu.be/VIDEOID.";

// Server-side reachability probe via YouTube's oEmbed endpoint; any failure means the fallback image is shown.
export async function isYouTubeVideoReachable(id: string): Promise<boolean> {
  try {
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, {
      signal: AbortSignal.timeout(3000), next: { revalidate: 3600 },
    });
    return response.ok;
  } catch { return false; }
}
