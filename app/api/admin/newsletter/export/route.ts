import { newsletterAdminRoute } from "@/lib/newsletter-admin.server";
import { listSubscribers } from "@/lib/newsletter-service.server";
import { buildSubscribersDocx, buildSubscribersXlsx, docxMime, xlsxMime } from "@/lib/newsletter-reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = newsletterAdminRoute(async (request) => {
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "xlsx" && format !== "docx") return Response.json({ error: "Choose xlsx or docx." }, { status: 400 });
  const rows = await listSubscribers();
  if (!rows) return Response.json({ error: "Subscribers could not be loaded. See the Sitewide Health check." }, { status: 503 });
  const now = new Date();
  const file = format === "xlsx" ? buildSubscribersXlsx(rows, now) : buildSubscribersDocx(rows, now);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": format === "xlsx" ? xlsxMime : docxMime,
      "Content-Disposition": `attachment; filename="c21-newsletter-subscribers-${now.toISOString().slice(0, 10)}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
});
