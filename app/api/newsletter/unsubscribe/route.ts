import { createUnsubscribeHandler } from "@/lib/newsletter-handlers";
import { setSubscriptionByToken } from "@/lib/newsletter-service.server";

export const runtime = "nodejs";

// RFC 8058 one-click target for the List-Unsubscribe header; the token in the query string is the only credential.
export const POST = createUnsubscribeHandler({ setStatus: setSubscriptionByToken });
