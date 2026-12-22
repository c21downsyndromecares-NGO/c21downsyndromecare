import { newsletterSchema } from "@/lib/newsletter";
import { allowRequest, clientAddress } from "@/lib/rate-limit";

export const runtime = "nodejs";

function validOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 2_000) return Response.json({ error: "Request is too large." }, { status: 413 });
  const address = clientAddress(request.headers);
  if (!allowRequest(`newsletter:${address}`, 5, 60_000)) return Response.json({ error: "Too many requests. Please try again shortly." }, { status: 429 });

  let input: unknown;
  let body: string;
  try { body = await request.text(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  if (new TextEncoder().encode(body).byteLength > 2_000) return Response.json({ error: "Request is too large." }, { status: 413 });
  try { input = JSON.parse(body) as unknown; } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = newsletterSchema.safeParse(input);
  if (!parsed.success) return Response.json({ error: "Enter a valid email address and agree to receive updates." }, { status: 400 });
  if (parsed.data.website) return Response.json({ error: "The subscription could not be accepted." }, { status: 400 });

  const apiKey = process.env.RESEND_API_KEY;
  const audienceId = process.env.RESEND_AUDIENCE_ID;
  if (!apiKey || !audienceId) return Response.json({ error: "Newsletter subscriptions are not configured yet. Please try again later." }, { status: 503 });

  let response: Response;
  try {
    response = await fetch(`https://api.resend.com/audiences/${encodeURIComponent(audienceId)}/contacts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: parsed.data.email, unsubscribed: false }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return Response.json({ error: "The subscription service is temporarily unavailable. Please try again later." }, { status: 503 });
  }
  if (!response.ok) return Response.json({ error: "We could not complete your subscription. Please try again later." }, { status: 502 });
  return Response.json({ ok: true }, { status: 201 });
}
