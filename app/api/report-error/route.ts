import "server-only";

import { headers } from "next/headers";
import { z } from "zod";
import { reportCodebaseError } from "@/lib/error-reporter";

export const runtime = "nodejs";

const schema = z.object({
  message: z.string().min(1).max(2000),
  digest: z.string().max(128).optional(),
  route: z.string().max(500).optional(),
  stack: z.string().max(10000).optional(),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid error report." }, { status: 400 });
  const requestHeaders = await headers();
  await reportCodebaseError({
    ...parsed.data,
    source: "client",
    route: parsed.data.route || requestHeaders.get("x-current-route") || "unknown",
  });
  return Response.json({ received: true });
}
