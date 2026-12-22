import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

export const runtime = "nodejs";

const formSchema = z.object({
  kind: z.enum(["inquiry", "enrollment", "volunteer", "event"]),
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  message: z.string().trim().min(1).max(3000),
  consent: z.preprocess((value) => value === "true" || value === true, z.literal(true)),
  programSlug: z.string().regex(/^[a-z0-9-]+$/).optional(),
  eventSlug: z.string().regex(/^[a-z0-9-]+$/).optional(),
  turnstileToken: z.string().min(1).max(2048),
});

function validOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ error: "Request origin is not allowed." }, { status: 403 });
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 10_000) return Response.json({ error: "Request is too large." }, { status: 413 });
  const address = clientAddress(request.headers);
  if (!allowRequest(`form:${address}`, 5, 60_000)) return Response.json({ error: "Too many requests. Please try again shortly." }, { status: 429 });
  let input: unknown;
  try { input = await request.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = formSchema.safeParse(input);
  if (!parsed.success) return Response.json({ error: "Check the required fields and try again." }, { status: 400 });
  let human = false;
  try { human = await verifyTurnstile(parsed.data.turnstileToken, address); } catch { return Response.json({ error: "Spam protection could not be verified. Please try again." }, { status: 503 }); }
  if (!human) return Response.json({ error: "Spam protection could not be verified. Please try again." }, { status: 403 });

  const supabase = createSupabaseAdminClient();
  if (!supabase) return Response.json({ error: "Enquiry delivery is not configured. Please contact C21 directly." }, { status: 503 });
  const { error } = await supabase.rpc("record_public_form", {
    p_kind: parsed.data.kind,
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_message: parsed.data.message,
    p_program_slug: parsed.data.programSlug ?? null,
    p_event_slug: parsed.data.eventSlug ?? null,
  });
  if (error) return Response.json({ error: "We could not save your enquiry. Please try again later." }, { status: 503 });
  return Response.json({ ok: true }, { status: 201 });
}
