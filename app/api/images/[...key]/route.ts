import { NextResponse } from "next/server";
import { presignImageRead, storageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  if (!key?.length || key[0] !== "events" || !storageConfigured()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const signed = await presignImageRead(key.join("/"));
    return NextResponse.redirect(signed, {
      status: 302,
      headers: { "Cache-Control": "public, max-age=300" },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
