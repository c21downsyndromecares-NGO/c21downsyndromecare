import { NextResponse } from "next/server";
import { getSearchIndex } from "@/lib/search-data.server";
import { searchIndex } from "@/lib/search";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 120) ?? "";
  if (!query) return NextResponse.json({ results: [] });
  const results = searchIndex(await getSearchIndex(), query);
  return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
