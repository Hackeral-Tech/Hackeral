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
import { runExtractJob } from "@/lib/engine/jobs";
import { COLLECTIONS, getEngineConfig } from "@/lib/engine/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COOLDOWN_MS = 5 * 60_000;

async function tick() {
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
  const run = await runExtractJob({ db, config, maxCandidates: 3, timeBudgetMs: 40_000, revalidate: true });

  return NextResponse.json({ ok: run.ok, counters: run.counters });
}

export async function POST() {
  return tick();
}

export async function GET() {
  return tick();
}
