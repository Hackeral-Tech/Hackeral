import { NextResponse } from "next/server";
import { BASE_QUERY, discover } from "@/lib/discovery";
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
  const saved = snap.docs.map((doc) => ({ ref: doc.ref, query: String(doc.data().query ?? "") }));
  /* With no saved query, the cron still asks the timeless question. It never guesses a year. */
  const queries = saved.length ? saved : [{ ref: null, query: BASE_QUERY }];
  let found = 0;

  for (const entry of queries) {
    const candidates = await discover(entry.query).catch(() => []);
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
        query: entry.query,
        queries: [entry.query],
        score: c.score ?? 0,
        status: "new",
        createdAt: new Date().toISOString(),
      });
      found += 1;
    }
    if (entry.ref) await entry.ref.update({ lastRunAt: new Date().toISOString() });
  }

  return NextResponse.json({ queries: queries.length, found });
}
