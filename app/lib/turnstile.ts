export async function verifyTurnstile(token: unknown, remoteIp: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (typeof token !== "string" || !token || !secret) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp && /^[\d.:a-f]+$/i.test(remoteIp)) form.set("remoteip", remoteIp);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return false;
  const result: { success?: boolean; hostname?: string } = await response.json();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return false;
  return result.success === true && result.hostname?.toLowerCase() === new URL(siteUrl).hostname.toLowerCase();
}
