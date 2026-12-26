import { getAdminSession } from "@/lib/admin-auth";
import { getCloudflareWebAnalytics } from "@/lib/cloudflare-analytics";

export async function GET(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const url = new URL(req.url);
  const range = url.searchParams.get("range") as "7d" | "30d" | null;

  if (!range || !["7d", "30d"].includes(range)) {
    return new Response(JSON.stringify({ error: "Invalid range parameter" }), { status: 400 });
  }

  const data = await getCloudflareWebAnalytics(range);
  return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
}
