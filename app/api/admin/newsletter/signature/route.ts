import { z } from "zod";
import { newsletterAdminRoute } from "@/lib/newsletter-admin.server";
import { saveSignature } from "@/lib/newsletter-service.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = newsletterAdminRoute(async (request, session) => {
  const parsed = z.object({ signature: z.string().trim().min(1).max(1_000) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a signature of up to 1,000 characters." }, { status: 400 });
  if (!(await saveSignature(parsed.data.signature, session.user.id))) return Response.json({ error: "The signature could not be saved." }, { status: 502 });
  return Response.json({ ok: true });
}, true);
