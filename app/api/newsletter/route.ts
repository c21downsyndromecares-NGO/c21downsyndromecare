import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { createSubscribeHandler } from "@/lib/newsletter-handlers";
import { subscribeEmail } from "@/lib/newsletter-service.server";

export const runtime = "nodejs";

export const POST = createSubscribeHandler({
  subscribe: subscribeEmail,
  allow: (request) => allowRequest(`newsletter:${clientAddress(request.headers)}`, 5, 60_000),
});
