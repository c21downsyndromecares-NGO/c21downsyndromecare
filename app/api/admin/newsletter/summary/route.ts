import { newsletterAdminRoute } from "@/lib/newsletter-admin.server";
import { getOutreachSummary } from "@/lib/newsletter-service.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = newsletterAdminRoute(async () => Response.json(await getOutreachSummary(), { headers: { "Cache-Control": "no-store" } }));
