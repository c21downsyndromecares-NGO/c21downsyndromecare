import { getAdminSession } from "@/lib/admin-auth";
import { withNewsletterAdmin } from "@/lib/newsletter-handlers";
import { getOutreachSummary } from "@/lib/newsletter-service.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// getAdminSession enforces the admin role, idle timeout and aal2; the wrapper adds the owner/admin role check.
export const GET = withNewsletterAdmin({ getSession: getAdminSession }, async () => Response.json(await getOutreachSummary(), { headers: { "Cache-Control": "no-store" } }));
