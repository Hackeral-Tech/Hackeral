import { NextResponse } from "next/server";
import { discover } from "@/lib/discovery";
import { adminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const db = adminDb();
  if (!db) return NextResponse.json({ error: "Firebase Admin is not configured" }, { status: 500 });

  const snap = await db.collection("discoveryQueries").where("enabled", "==", true).limit(10).get();
  let found = 0;

  for (const doc of snap.docs) {
    const q = doc.data();
    const candidates = await discover(q.query).catch(() => []);
    for (const c of candidates) {
      const existing = await db.collection("discoveryCandidates").where("url", "==", c.url).limit(1).get();
      if (!existing.empty) continue;
      await db.collection("discoveryCandidates").add({
        url: c.url,
        title: c.title,
        snippet: c.snippet,
        domain: (() => {
          try {
            return new URL(c.url).hostname.replace(/^www\./, "");
          } catch {
            return null;
          }
        })(),
        provider: c.provider,
        query: q.query,
        score: (c as { score?: number }).score ?? 0,
        status: "new",
        createdAt: new Date().toISOString(),
      });
      found += 1;
    }
    await doc.ref.update({ lastRunAt: new Date().toISOString() });
  }

  return NextResponse.json({ queries: snap.size, found });
}
