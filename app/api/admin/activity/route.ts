import { getAdminSession } from "@/lib/admin-auth";
import { markAdminActivity } from "@/lib/admin-session-cookies.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ error: "Request origin is not allowed." }, { status: 403 });
  if (!(await getAdminSession())) return Response.json({ error: "Session expired." }, { status: 401 });
  let path: unknown;
  try { path = (await request.json() as { path?: unknown }).path; } catch { path = undefined; }
  await markAdminActivity(path);
  return Response.json({ ok: true });
}
