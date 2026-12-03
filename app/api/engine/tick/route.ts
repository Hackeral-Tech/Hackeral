/* A tick from a page view.
 *
 * The engine has to advance without anyone pressing anything, and the free plan gives one
 * scheduled run a day. So pages nudge this endpoint, which does a small bounded pass.
 *
 * It is public on purpose — a visitor cannot authenticate — so it is guarded by a
 * server-side cooldown (one pass every five minutes, however many people ask) and by the
 * job lock. A tick processes three candidates at most: the point is steady progress, not
 * spending someone's quota in a burst. */

import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { runDiscoverJob, runExtractJob } from "@/lib/engine/jobs";
import { COLLECTIONS, getEngineConfig } from "@/lib/engine/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COOLDOWN_MS = 2 * 60_000;
/** How often a tick is allowed to go looking for new pages rather than process the queue. */
const DISCOVER_EVERY_MS = 2 * 60 * 60_000;

async function tick(request: Request) {
  const db = adminDb();
  if (!db) return NextResponse.json({ ok: false, error: "not configured" }, { status: 503 });

  const ref = db.collection(COLLECTIONS.state).doc("tick");
  try {
    const snap = await ref.get();
    const last = Date.parse(String(snap.data()?.at ?? "")) || 0;
    if (Date.now() - last < COOLDOWN_MS) {
      return NextResponse.json({ ok: true, skipped: "cooldown" });
    }
    await ref.set({ at: new Date().toISOString() }, { merge: true });
  } catch {
    return NextResponse.json({ ok: true, skipped: "unavailable" });
  }

  const config = await getEngineConfig(db);
  const mode = new URL(request.url).searchParams.get("mode");

  /* Mostly process; every couple of hours, go looking. Processing only ever drains a queue,
   * and discovery only ever grows one — alternating is what keeps the directory both full
   * and fresh without anyone deciding which. */
  const discoverRef = db.collection(COLLECTIONS.state).doc("discover");
  let dueDiscovery = false;
  try {
    const snap = await discoverRef.get();
    dueDiscovery = Date.now() - (Date.parse(String(snap.data()?.at ?? "")) || 0) > DISCOVER_EVERY_MS;
    if (dueDiscovery) await discoverRef.set({ at: new Date().toISOString() }, { merge: true });
  } catch {
    /* fall through to processing */
  }

  const run = mode === "discover" || (!mode && dueDiscovery)
    ? await runDiscoverJob({ db, config, maxCandidates: 3, timeBudgetMs: 40_000, revalidate: true })
    : await runExtractJob({ db, config, maxCandidates: 3, timeBudgetMs: 40_000, revalidate: true });

  return NextResponse.json({
    ok: run.ok,
    mode: mode === "discover" || (!mode && dueDiscovery) ? "discover" : "extract",
    counters: run.counters,
  });
}

export async function POST(request: Request) {
  return tick(request);
}

export async function GET(request: Request) {
  return tick(request);
}
