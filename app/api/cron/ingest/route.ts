import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { extractEventFromUrl } from "@/lib/ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const db = adminDb();
  if (!db) return NextResponse.json({ error: "Firebase Admin is not configured" }, { status: 500 });

  const snap = await db.collection("ingestionSources").where("enabled", "==", true).get();
  let queued = 0;

  for (const doc of snap.docs) {
    const source = doc.data();
    const parsed = await extractEventFromUrl(source.url).catch(() => null);
    if (parsed) {
      const existing = await db.collection("ingestionItems").where("url", "==", source.url).limit(1).get();
      if (existing.empty) {
        await db.collection("ingestionItems").add({
          source: source.name ?? "web",
          url: source.url,
          parsed,
          confidence: parsed.confidence,
          status: "new",
          createdAt: new Date().toISOString(),
        });
        queued += 1;
      }
    }
    await doc.ref.update({ lastRunAt: new Date().toISOString() });
  }

  return NextResponse.json({ queued, sources: snap.size });
}
