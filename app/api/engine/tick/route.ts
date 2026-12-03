/* A tick from a page view.
 *
 * The engine has to advance without anyone pressing anything, and the free plan gives one
 * scheduled run a day. So pages nudge this endpoint, which does a bounded pass and then
 * asks for another one after it has responded — until the queue is empty.
 *
 * It is public on purpose (a visitor cannot authenticate), so it is guarded by a
 * server-side cooldown on the *first* call of a chain and by the job lock. Chained rounds
 * skip the cooldown because they are the same request continuing, not new traffic. */

import { after, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { runDiscoverJob, runExtractJob } from "@/lib/engine/jobs";
import { COLLECTIONS, getEngineConfig } from "@/lib/engine/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COOLDOWN_MS = 2 * 60_000;
/** How often a chain is allowed to go looking for new pages rather than process the queue. */
const DISCOVER_EVERY_MS = 2 * 60 * 60_000;
/** Rounds in one chain. Each round must finish inside the platform's 60-second limit:
 *  three candidates at a time is about forty-five seconds, six is not. */
const MAX_ROUNDS = 6;
const PER_ROUND = 3;

async function tick(request: Request) {
  const db = adminDb();
  if (!db) return NextResponse.json({ ok: false, error: "not configured" }, { status: 503 });

  const url = new URL(request.url);
  const round = Number(url.searchParams.get("round") ?? "0") || 0;
  const mode = url.searchParams.get("mode");

  /* Only the first call of a chain is rate-limited by traffic. */
  if (round === 0) {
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
  }

  const config = await getEngineConfig(db);

  /* Mostly process; every couple of hours, go looking. Processing only ever drains a queue,
   * discovery only ever grows one — alternating keeps the directory full and fresh. */
  const discoverRef = db.collection(COLLECTIONS.state).doc("discover");
  let dueDiscovery = false;
  if (round === 0 && !mode) {
    try {
      const snap = await discoverRef.get();
      dueDiscovery = Date.now() - (Date.parse(String(snap.data()?.at ?? "")) || 0) > DISCOVER_EVERY_MS;
      if (dueDiscovery) await discoverRef.set({ at: new Date().toISOString() }, { merge: true });
    } catch {
      /* fall through to processing */
    }
  }

  const discovering = mode === "discover" || (!mode && dueDiscovery);
  const options = { db, config, maxCandidates: PER_ROUND, timeBudgetMs: 45_000, revalidate: true };
  const run = discovering ? await runDiscoverJob(options) : await runExtractJob(options);

  /* Keep going: a chain of five rounds clears a typical backlog in one minute of wall time. */
  const pending = Number(run.counters.deferredForBudget ?? 0);
  const canChain = !discovering && pending > 0 && round < MAX_ROUNDS;

  if (canChain) {
    const next = new URL("/api/engine/tick/", url.origin);
    next.searchParams.set("mode", "extract");
    next.searchParams.set("round", String(round + 1));
    try {
      after(async () => {
        try {
          await fetch(next.toString(), { method: "POST", cache: "no-store" });
        } catch {
          /* the schedule will pick it up */
        }
      });
    } catch {
      /* outside a request scope */
    }
  }

  return NextResponse.json({
    ok: run.ok,
    mode: discovering ? "discover" : "extract",
    round,
    pending,
    chained: canChain,
    counters: run.counters,
  });
}

export async function POST(request: Request) {
  return tick(request);
}

export async function GET(request: Request) {
  return tick(request);
}
