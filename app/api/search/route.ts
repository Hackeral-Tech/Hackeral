import { NextResponse } from "next/server";
import { runSearch } from "@/lib/search";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const query = typeof (body as { query?: unknown })?.query === "string" ? (body as { query: string }).query : "";
  if (!query.trim()) return NextResponse.json({ error: "Query is required" }, { status: 400 });

  const { filters, results } = await runSearch(query.slice(0, 200));
  return NextResponse.json({
    query,
    filters,
    results: results.map((e) => ({
      code: e.code,
      title: e.title,
      city: e.city,
      start: e.start,
      end: e.end,
      deadline: e.deadline,
      format: e.format,
      tracks: e.tracks,
      url: `/event/${e.code}/`,
    })),
  });
}
