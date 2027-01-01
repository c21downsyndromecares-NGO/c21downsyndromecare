import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { turnstileMessages, verifyTurnstileToken } from "@/lib/turnstile";
import { sendApplicationConfirmation } from "@/lib/email";
import { sendContactNotification } from "@/lib/contact-notification";
import { resolveContactRecipient } from "@/lib/email-routing";
import { getSiteConfig } from "@/lib/public-site-config.server";
import { reportCodebaseError } from "@/lib/error-reporter";

export const runtime = "nodejs";

const formSchema = z.object({
  kind: z.enum(["inquiry", "enrollment", "volunteer", "event"]),
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional(),
  subject: z.string().trim().max(150).optional(),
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
  const human = await verifyTurnstileToken(parsed.data.turnstileToken, address, { action: "form" });
  if (!human.ok && human.code !== "ok") return Response.json({ error: turnstileMessages[human.code].error }, { status: turnstileMessages[human.code].status });

  const supabase = createSupabaseAdminClient();
  if (!supabase) return Response.json({ error: "Enquiry delivery is not configured. Please contact Chromosome 21 Down Syndrome Care Foundation directly." }, { status: 503 });
  const { data: formId, error } = await supabase.rpc("record_public_form", {
    p_kind: parsed.data.kind,
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_message: parsed.data.message,
    p_program_slug: parsed.data.programSlug ?? null,
    p_event_slug: parsed.data.eventSlug ?? null,
  });
  if (error) return Response.json({ error: "We could not save your enquiry. Please try again later." }, { status: 503 });
  let contactEmail = resolveContactRecipient();
  try { contactEmail = (await getSiteConfig()).contactEmail; }
  catch { await reportContactDeliveryIssue("The published contact email setting could not be loaded; the default recipient was used."); }
  const contactNotification = await sendContactNotification(contactEmail, {
    name: parsed.data.name, email: parsed.data.email, message: parsed.data.message, kind: parsed.data.kind,
    phone: parsed.data.phone, subject: parsed.data.subject, timestamp: new Date().toISOString(),
  }, { idempotencyKey: `c21-contact-notification-${formId}` });
  if (!contactNotification.ok) {
    const reason = contactNotification.status ? `Resend returned HTTP ${contactNotification.status}` : contactNotification.reason;
    await reportContactDeliveryIssue(`Contact notification email delivery failed (${reason}).`);
  }
  let emailStatus: "queued" | "sent" | "failed" = "queued";
  if (process.env.RESEND_API_KEY && process.env.NEXT_PUBLIC_SITE_URL) {
    const { data: emailJob, error: jobError } = await supabase.from("email_jobs")
      .select("id").eq("entity_id", formId).eq("job_type", "application_confirmation").maybeSingle();
    if (!jobError && emailJob) {
      const { data: claimed, error: claimError } = await supabase.rpc("claim_email_job", { p_job_id: emailJob.id });
      const job = Array.isArray(claimed) ? claimed[0] as { id: string; recipient: string; payload: { name?: string; kind?: string } } | undefined : undefined;
      if (!claimError && job?.recipient) {
        let delivered = false;
        try {
          delivered = await sendApplicationConfirmation(
            job.recipient,
            job.payload?.name ?? "there",
            job.payload?.kind ?? "inquiry",
            process.env.NEXT_PUBLIC_SITE_URL,
            job.id,
          );
        } catch { delivered = false; }
        const { error: finishError } = await supabase.rpc("finish_email_job", {
          p_job_id: job.id,
          p_sent: delivered,
          p_error: delivered ? null : "Transactional email provider did not accept the message.",
        });
        if (!finishError) emailStatus = delivered ? "sent" : "failed";
      }
    }
  }
  return Response.json({ ok: true, emailStatus }, { status: 201 });
}

async function reportContactDeliveryIssue(message: string) {
  try { await reportCodebaseError({ route: "/api/forms", message, source: "server" }); }
  catch { console.error("[contact] Notification issue could not be recorded in admin diagnostics."); }
}
