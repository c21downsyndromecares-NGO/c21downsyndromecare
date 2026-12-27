import { z } from "zod";
import { donationChannels, isCurrency } from "@/lib/donation-config";
import { startDonation } from "@/lib/donation-flow";
import { createDonationFlowDeps } from "@/lib/donation-service.server";
import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { ledgerDonorMessages, logLedgerFailure, missingLedgerEnv } from "@/lib/ledger-readiness";
import { turnstileMessages, verifyTurnstileToken } from "@/lib/turnstile";

export const runtime = "nodejs";
const schema = z.object({
  amount: z.number().int().positive(),
  currency: z.string().refine(isCurrency),
  frequency: z.enum(["one-time", "monthly"]),
  channel: z.enum(donationChannels as [string, ...string[]]),
  anonymous: z.boolean(),
  fullName: z.string().trim().max(120).optional(),
  email: z.email().max(254),
  turnstileToken: z.string().min(1).max(2048),
});

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  try {
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) return Response.json({ error: "Request origin is not allowed." }, { status: 403 });
  } catch { return Response.json({ error: "Request origin is not allowed." }, { status: 403 }); }
  if (Number(request.headers.get("content-length") ?? 0) > 10_000) return Response.json({ error: "Request is too large." }, { status: 413 });
  const ip = clientAddress(request.headers);
  if (!allowRequest(`donate:${ip}`, 5, 60_000)) return Response.json({ error: "Too many requests. Please try again shortly." }, { status: 429 });
  let input: unknown;
  try { input = await request.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return Response.json({ error: "Enter a valid donation amount, email and spam-protection response." }, { status: 400 });
  const human = await verifyTurnstileToken(parsed.data.turnstileToken, ip, { action: "donate" });
  if (!human.ok && human.code !== "ok") return Response.json({ error: turnstileMessages[human.code].error }, { status: turnstileMessages[human.code].status });

  const deps = createDonationFlowDeps();
  if (!deps) {
    logLedgerFailure("configuration", { kind: "env", code: "missing-env", target: null, hint: "Set the listed environment variables on the server." }, missingLedgerEnv(process.env));
    return Response.json({ error: ledgerDonorMessages.env }, { status: 503 });
  }
  const { turnstileToken: _token, ...donation } = parsed.data;
  void _token;
  const normalizedChannel = donation.frequency === "monthly" ? "card" : donation.channel;
  const result = await startDonation({ ...donation, channel: normalizedChannel as (typeof donationChannels)[number] }, deps);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ authorizationUrl: result.authorizationUrl, accessCode: result.accessCode, reference: result.reference }, { status: 200 });
}
