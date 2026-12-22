import { z } from "zod";
import { donationAmountIsValid } from "@/lib/security";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

export const runtime = "nodejs";
const schema = z.object({
  amount: z.number().int().refine(donationAmountIsValid),
  frequency: z.enum(["one-time", "monthly"]),
  anonymous: z.boolean(),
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
  if (parsed.data.frequency === "monthly") return Response.json({ error: "Monthly giving is not available yet. Please choose a one-time contribution." }, { status: 501 });
  let human = false;
  try { human = await verifyTurnstile(parsed.data.turnstileToken, ip); } catch { return Response.json({ error: "Spam protection could not be verified. Please try again." }, { status: 503 }); }
  if (!human) return Response.json({ error: "Spam protection could not be verified. Please try again." }, { status: 403 });

  const secret = process.env.PAYSTACK_SECRET_KEY;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!secret || !siteUrl) return Response.json({ error: "Secure donation checkout is not configured yet." }, { status: 503 });
  const supabase = createSupabaseAdminClient();
  if (!supabase) return Response.json({ error: "Donation processing is not configured yet." }, { status: 503 });
  const { randomUUID } = await import("node:crypto");
  const reference = `c21_${randomUUID().replaceAll("-", "")}`;
  const { error: preparationError } = await supabase.rpc("prepare_donation", {
    p_reference: reference,
    p_amount_kobo: parsed.data.amount * 100,
    p_email: parsed.data.email,
    p_is_anonymous: parsed.data.anonymous,
  });
  if (preparationError) return Response.json({ error: "The C21 donation ledger is not ready. No payment was started." }, { status: 503 });
  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: parsed.data.email,
      amount: parsed.data.amount * 100,
      currency: "NGN",
      reference,
      callback_url: new URL("/donate/success", siteUrl).toString(),
      metadata: { custom_fields: [{ display_name: "Public anonymity", variable_name: "anonymous", value: parsed.data.anonymous ? "yes" : "no" }] },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json();
  if (!response.ok || result.status !== true || typeof result.data?.authorization_url !== "string") {
    return Response.json({ error: "Paystack could not start a secure checkout. Please try again later." }, { status: 502 });
  }
  return Response.json({ authorizationUrl: result.data.authorization_url }, { status: 200 });
}
