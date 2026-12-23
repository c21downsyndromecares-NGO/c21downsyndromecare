import { reconcileWebhook } from "@/lib/donation-flow";
import { createDonationFlowDeps, getPaystackSecret } from "@/lib/donation-service.server";
import { verifyPaystackSignature } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) return Response.json({ error: "Payload too large." }, { status: 413 });
  const secret = getPaystackSecret();
  if (!secret || !verifyPaystackSignature(rawBody, request.headers.get("x-paystack-signature"), secret)) {
    return Response.json({ error: "Invalid Paystack signature." }, { status: 401 });
  }
  const deps = createDonationFlowDeps();
  if (!deps) return Response.json({ error: "Donation ledger is unavailable." }, { status: 503 });
  const result = await reconcileWebhook(rawBody, deps);
  return Response.json(result.body, { status: result.status });
}
