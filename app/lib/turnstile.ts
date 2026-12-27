import { getSiteUrl } from "./site-url";
import { reportAppError } from "@/lib/error-reporter";

export type TurnstileCode = "ok" | "missing-token" | "not-configured" | "rejected" | "hostname" | "action" | "unavailable";
export type TurnstileResult = { ok: boolean; code: TurnstileCode; errorCodes?: string[]; hostname?: string };

export const turnstileMessages: Record<Exclude<TurnstileCode, "ok">, { status: number; error: string }> = {
  "missing-token": { status: 400, error: "Complete the spam-protection check and try again." },
  "not-configured": { status: 503, error: "Spam protection is not configured on this site yet, so submissions are unavailable. Please contact Chromosome 21 Down Syndrome Care Foundation directly." },
  rejected: { status: 403, error: "The spam-protection check expired or failed. Complete it again and resubmit; your details are still here." },
  hostname: { status: 403, error: "The spam-protection check was completed on a different site. Reload this page and try again." },
  action: { status: 403, error: "The spam-protection check did not match this form. Reload the page and try again." },
  unavailable: { status: 503, error: "Spam protection could not be reached. Please try again shortly." },
};

type VerifyOptions = { action?: string; fetchImpl?: typeof fetch };

function allowedHostnames(): string[] {
  const extra = (process.env.TURNSTILE_ALLOWED_HOSTNAMES ?? "").split(",").map(normalizeHostname).filter(Boolean);
  const hosts = [normalizeHostname(new URL(getSiteUrl()).hostname), ...extra, "c21downsyndromecare.org", "c21downsyndromecare.vercel.app", "localhost"];
  return hosts;
}

function normalizeHostname(hostname: string): string {
  return hostname.replace(/:\d+$/, "").replace(/^www\./i, "").trim().toLowerCase();
}

async function reportTurnstileFailure(errorCodes: string[], hostname?: string, detail?: string) {
  await reportAppError({
    source: "server",
    route: "/donate",
    message: `Turnstile/donation server failure: ${JSON.stringify({ errorCodes, hostname: hostname || null, detail: detail || null })}`,
  });
}

// Server-side Siteverify. Never trust the browser token alone; fail closed on every uncertainty.
export async function verifyTurnstileToken(token: unknown, remoteIp: string | null, options: VerifyOptions = {}): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    await reportTurnstileFailure(["missing-TURNSTILE_SECRET_KEY"]);
    return { ok: false, code: "not-configured", errorCodes: ["missing-TURNSTILE_SECRET_KEY"] };
  }
  if (typeof token !== "string" || !token) return { ok: false, code: "missing-token" };
  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp && /^[\d.:a-f]+$/i.test(remoteIp)) form.set("remoteip", remoteIp);
  let result: { success?: boolean; hostname?: string; action?: string; "error-codes"?: string[] };
  try {
    const response = await (options.fetchImpl ?? fetch)("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      const errorCodes = [`http-${response.status}`];
      await reportTurnstileFailure(errorCodes);
      return { ok: false, code: "unavailable", errorCodes };
    }
    result = await response.json();
  } catch {
    return { ok: false, code: "unavailable" };
  }
  const errorCodes = result["error-codes"] ?? [];
  if (result.success !== true) {
    const configOrServer = errorCodes.some((code) => ["invalid-input-secret", "hostname-mismatch"].includes(code));
    if (configOrServer) await reportTurnstileFailure(errorCodes, result.hostname);
    if (errorCodes.includes("hostname-mismatch")) {
      return { ok: false, code: "hostname", errorCodes, hostname: result.hostname };
    }
    return { ok: false, code: "rejected", errorCodes, hostname: result.hostname };
  }
  const receivedHostname = result.hostname ? normalizeHostname(result.hostname) : "";
  if (!receivedHostname || !allowedHostnames().includes(receivedHostname)) {
    await reportTurnstileFailure(["hostname-mismatch"], result.hostname);
    return { ok: false, code: "hostname", errorCodes: ["hostname-mismatch"], hostname: result.hostname };
  }
  if (options.action && result.action !== options.action) return { ok: false, code: "action" };
  return { ok: true, code: "ok" };
}

export async function verifyTurnstile(token: unknown, remoteIp: string | null, options: VerifyOptions = {}): Promise<boolean> {
  return (await verifyTurnstileToken(token, remoteIp, options)).ok;
}
