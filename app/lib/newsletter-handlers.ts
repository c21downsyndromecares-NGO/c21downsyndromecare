// Pure request handlers (no server-only imports) so validation, friendly errors and the admin guard can be unit tested.
import { newsletterFriendlyError, newsletterSchema, isUnsubscribeToken } from "./newsletter";
import type { SubscribeResult } from "./newsletter-service.server";

export function validOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function createSubscribeHandler(deps: { subscribe: (email: string) => Promise<SubscribeResult>; allow: (request: Request) => boolean }) {
  return async function POST(request: Request): Promise<Response> {
    if (!validOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    if (Number(request.headers.get("content-length") ?? 0) > 2_000) return json({ error: "Request is too large." }, 413);
    if (!deps.allow(request)) return json({ error: "Too many requests. Please try again shortly." }, 429);
    let body: string;
    try { body = await request.text(); } catch { return json({ error: "Invalid request body." }, 400); }
    if (new TextEncoder().encode(body).byteLength > 2_000) return json({ error: "Request is too large." }, 413);
    let input: unknown;
    try { input = JSON.parse(body) as unknown; } catch { return json({ error: "Invalid request body." }, 400); }
    const parsed = newsletterSchema.safeParse(input);
    if (!parsed.success) return json({ error: "Enter a valid email address and agree to receive updates." }, 400);
    if (parsed.data.website) return json({ error: "The subscription could not be accepted." }, 400);
    let result: SubscribeResult;
    try { result = await deps.subscribe(parsed.data.email); } catch { result = { ok: false, reason: "storage_failed" }; }
    // Configuration and storage faults are logged by the service and surfaced in the admin health check, never to visitors.
    if (!result.ok) return json({ error: newsletterFriendlyError }, 503);
    return json({ ok: true }, 201);
  };
}

export function createUnsubscribeHandler(deps: { setStatus: (token: string, status: "unsubscribed") => Promise<boolean> }) {
  return async function POST(request: Request): Promise<Response> {
    const token = new URL(request.url).searchParams.get("token");
    if (!isUnsubscribeToken(token)) return json({ error: "This unsubscribe link is not valid." }, 400);
    const ok = await deps.setStatus(token, "unsubscribed").catch(() => false);
    return ok ? json({ ok: true }, 200) : json({ error: "This unsubscribe link is not valid." }, 404);
  };
}

export type AdminGuardSession = { user: { id: string }; role: string } | null;

// Owners and admins only; if the account has MFA enrolled the session must be aal2. Runs before any data access.
export function withNewsletterAdmin<Session extends NonNullable<AdminGuardSession>>(options: {
  getSession: () => Promise<Session | null>;
  assuranceOk?: (session: Session) => Promise<boolean>;
  requireOrigin?: boolean;
}, handler: (request: Request, session: Session) => Promise<Response>) {
  return async function route(request: Request): Promise<Response> {
    if (options.requireOrigin && !validOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    let session: Session | null;
    try { session = await options.getSession(); } catch { session = null; }
    if (!session) return json({ error: "Authentication required." }, 401);
    if (!["owner", "admin"].includes(session.role)) return json({ error: "You do not have permission to manage newsletters." }, 403);
    if (options.assuranceOk && !(await options.assuranceOk(session).catch(() => false))) return json({ error: "Multi-factor verification (aal2) is required." }, 403);
    try { return await handler(request, session); } catch { return json({ error: "The request could not be completed." }, 500); }
  };
}
