import { z } from "zod";
import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { cancelSubscriptionForCurrentUser } from "@/lib/subscription-cancellation.server";

export const runtime = "nodejs";
const schema = z.object({ subscriptionId: z.uuid() });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  try {
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) return Response.json({ error: "Request origin is not allowed." }, { status: 403 });
  } catch { return Response.json({ error: "Request origin is not allowed." }, { status: 403 }); }
  if (Number(request.headers.get("content-length") ?? 0) > 1_000) return Response.json({ error: "Request is too large." }, { status: 413 });
  if (!allowRequest(`cancel-subscription:${clientAddress(request.headers)}`, 5, 60_000)) return Response.json({ error: "Too many requests. Please try again shortly." }, { status: 429 });
  let input: unknown;
  try { input = await request.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return Response.json({ error: "Select a valid subscription." }, { status: 400 });

  const result = await cancelSubscriptionForCurrentUser(parsed.data.subscriptionId);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ cancelled: true, alreadyCancelled: result.alreadyCancelled });
}
