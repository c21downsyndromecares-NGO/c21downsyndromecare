import { newsletterAdminRoute } from "@/lib/newsletter-admin.server";
import { parseRecipientList, sendSchema } from "@/lib/newsletter";
import { sendCampaign } from "@/lib/newsletter-service.server";
import { allowRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = newsletterAdminRoute(async (request, session) => {
  if (!allowRequest(`newsletter-send:${session.user.id}`, 6, 60_000)) return Response.json({ error: "Too many sends. Wait a minute and try again." }, { status: 429 });
  const parsed = sendSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a subject (up to 150 characters) and a message." }, { status: 400 });
  const input = parsed.data;
  if (input.mode === "all" && !input.confirmAll) return Response.json({ error: "Confirm the send to all active subscribers first." }, { status: 400 });
  const { valid, invalid } = parseRecipientList(input.recipients);
  if (invalid.length) return Response.json({ error: `Fix these addresses: ${invalid.slice(0, 5).join(", ")}` }, { status: 400 });
  if (input.mode === "specific" && !valid.length) return Response.json({ error: "Add at least one valid recipient email." }, { status: 400 });
  const outcome = await sendCampaign({ mode: input.mode, recipients: valid, subject: input.subject, body: input.body, signature: input.signature, userId: session.user.id });
  return outcome.ok ? Response.json(outcome) : Response.json({ error: outcome.error }, { status: outcome.status });
}, true);
