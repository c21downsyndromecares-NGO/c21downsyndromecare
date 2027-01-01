import "server-only";
import { getAdminSession } from "@/lib/admin-auth";
import { withNewsletterAdmin } from "@/lib/newsletter-handlers";

type Session = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

// getAdminSession already requires aal2; owner/admin role and (for writes) same-origin are added here.
export const newsletterAdminRoute = (handler: (request: Request, session: Session) => Promise<Response>, requireOrigin = false) =>
  withNewsletterAdmin({ getSession: getAdminSession, requireOrigin }, handler);
