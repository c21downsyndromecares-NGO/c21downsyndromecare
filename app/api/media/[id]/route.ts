import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { parseMediaDerivatives } from "@/lib/media-service";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const width = Number(new URL(request.url).searchParams.get("width"));
  if (!z.uuid().safeParse(id).success || !Number.isInteger(width) || width < 0 || width > 1920) {
    return new Response("Invalid image request", { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return new Response("Image unavailable", { status: 503, headers: { "Cache-Control": "private, no-store" } });
  const supabase = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("get_published_media_variants", { p_media_ids: [id] });
  if (error) return new Response("Image unavailable", { status: 503, headers: { "Cache-Control": "private, no-store" } });
  const asset = data?.[0];
  const path = asset && ((asset.width === width || (asset.width === null && width === 0)) ? asset.storage_path : parseMediaDerivatives(asset.derivatives).find((item) => item.width === width)?.path);
  if (!path) return new Response("Image not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const { data: image, error: storageError } = await supabase.storage.from("c21-media").download(path);
  if (storageError || !image) return new Response("Image unavailable", { status: 503, headers: { "Cache-Control": "private, no-store" } });
  return new Response(image, { headers: { "Content-Type": asset.width === null ? asset.mime_type : "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
