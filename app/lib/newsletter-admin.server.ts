import "server-only";
import { getAdminSession } from "@/lib/admin-auth";
import { withNewsletterAdmin } from "@/lib/newsletter-handlers";

type Session = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

// Accounts with MFA enrolled must have completed it (aal2) before managing subscribers.
async function assuranceOk(session: Session): Promise<boolean> {
  const { data, error } = await session.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel !== "aal2" || data.currentLevel === "aal2";
}

export const newsletterAdminRoute = (handler: (request: Request, session: Session) => Promise<Response>, requireOrigin = false) =>
  withNewsletterAdmin({ getSession: getAdminSession, assuranceOk, requireOrigin }, handler);
