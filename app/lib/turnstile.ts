import { getSiteUrl } from "./site-url";

export type TurnstileCode = "ok" | "missing-token" | "not-configured" | "rejected" | "hostname" | "action" | "unavailable";
export type TurnstileResult = { ok: boolean; code: TurnstileCode };

export const turnstileMessages: Record<Exclude<TurnstileCode, "ok">, { status: number; error: string }> = {
  "missing-token": { status: 400, error: "Complete the spam-protection check and try again." },
  "not-configured": { status: 503, error: "Spam protection is not configured on this site yet, so submissions are unavailable. Please contact C21 directly." },
  rejected: { status: 403, error: "The spam-protection check expired or failed. Complete it again and resubmit; your details are still here." },
  hostname: { status: 403, error: "The spam-protection check was completed on a different site. Reload this page and try again." },
  action: { status: 403, error: "The spam-protection check did not match this form. Reload the page and try again." },
  unavailable: { status: 503, error: "Spam protection could not be reached. Please try again shortly." },
};

type VerifyOptions = { action?: string; fetchImpl?: typeof fetch };

function allowedHostnames(): string[] {
  const extra = (process.env.TURNSTILE_ALLOWED_HOSTNAMES ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  const hosts = [new URL(getSiteUrl()).hostname.toLowerCase(), ...extra];
  if (process.env.NODE_ENV !== "production") hosts.push("localhost");
  return hosts;
}

// Server-side Siteverify. Never trust the browser token alone; fail closed on every uncertainty.
export async function verifyTurnstileToken(token: unknown, remoteIp: string | null, options: VerifyOptions = {}): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { ok: false, code: "not-configured" };
  if (typeof token !== "string" || !token) return { ok: false, code: "missing-token" };
  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp && /^[\d.:a-f]+$/i.test(remoteIp)) form.set("remoteip", remoteIp);
  let result: { success?: boolean; hostname?: string; action?: string };
  try {
    const response = await (options.fetchImpl ?? fetch)("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { ok: false, code: "unavailable" };
    result = await response.json();
  } catch {
    return { ok: false, code: "unavailable" };
  }
  if (result.success !== true) return { ok: false, code: "rejected" };
  if (!result.hostname || !allowedHostnames().includes(result.hostname.toLowerCase())) return { ok: false, code: "hostname" };
  if (options.action && result.action !== options.action) return { ok: false, code: "action" };
  return { ok: true, code: "ok" };
}

export async function verifyTurnstile(token: unknown, remoteIp: string | null, options: VerifyOptions = {}): Promise<boolean> {
  return (await verifyTurnstileToken(token, remoteIp, options)).ok;
}
