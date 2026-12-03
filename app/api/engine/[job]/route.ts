/* Scheduled entry points.
 *
 * One authenticated route serves every job so there is a single place where the secret is
 * checked and a single place where the lock is taken. A missing CRON_SECRET refuses the
 * request: an unauthenticated job endpoint that silently does nothing is fine, one that
 * runs the discovery engine is not.
 *
 *   GET /api/engine/discover?limit=6
 *   GET /api/engine/extract?limit=8
 *   GET /api/engine/retry
 *   GET /api/engine/monitor?limit=6
 *   GET /api/engine/closing-soon
 *   GET /api/engine/expire
 *   GET /api/engine/run
 *
 * Authorization: Bearer <CRON_SECRET>   (Vercel Cron sends this automatically)
 *                x-cron-secret: <CRON_SECRET>
 */

import { after, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { COLLECTIONS, getEngineConfig } from "@/lib/engine/store";
import {
  runClosingSoon,
  runDiscoverJob,
  runEngine,
  runExpire,
  runMonitor,
  runRetryJob,
  runExtractJob,
} from "@/lib/engine/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const JOBS = ["discover", "extract", "retry", "monitor", "closing-soon", "expire", "run"] as const;
type JobName = (typeof JOBS)[number];

/** How many times one trigger may continue itself while candidates remain. */
const MAX_ROUNDS = 8;

function authorised(request: Request): { ok: boolean; reason?: string } {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { ok: false, reason: "CRON_SECRET is not configured" };

  const header = request.headers.get("authorization");
  if (header === `Bearer ${secret}`) return { ok: true };

  const alt = request.headers.get("x-cron-secret");
  if (alt && alt === secret) return { ok: true };

  return { ok: false, reason: "unauthorised" };
}

async function handle(request: Request, context: { params: Promise<{ job: string }> }) {
  const auth = authorised(request);
  if (!auth.ok) {
    const status = auth.reason === "unauthorised" ? 401 : 503;
    return NextResponse.json({ ok: false, error: auth.reason }, { status });
  }

  const { job } = await context.params;
  if (!JOBS.includes(job as JobName)) {
    return NextResponse.json({ ok: false, error: `unknown job: ${job}` }, { status: 404 });
  }

  const db = adminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "Firebase Admin is not configured" }, { status: 503 });
  }

  const url = new URL(request.url);
  const limit = Number(url.searchParams.get("limit"));
  const budget = Number(url.searchParams.get("budgetMs"));
  const config = await getEngineConfig(db);

  /* A page render can ask the engine to advance. Many visitors means many asks, so the
   * first one in a window wins and the rest are told to come back later. */
  const kick = url.searchParams.get("kick");
  if (kick) {
    const stateRef = db.collection(COLLECTIONS.state).doc("kick");
    const state = await stateRef.get();
    const last = Date.parse(String(state.data()?.at ?? "")) || 0;
    if (Date.now() - last < 120_000) {
      return NextResponse.json({ ok: true, skipped: "cooldown", kick });
    }
    await stateRef.set({ at: new Date().toISOString(), reason: kick }, { merge: true }).catch(() => undefined);
  }

  const options = {
    db,
    config,
    maxCandidates: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 40) : undefined,
    timeBudgetMs: Number.isFinite(budget) && budget > 0 ? Math.min(budget, 50_000) : undefined,
    revalidate: true,
  };

  const started = Date.now();
  const run =
    job === "discover"
      ? await runDiscoverJob(options)
      : job === "extract"
        ? await runExtractJob(options)
        : job === "retry"
          ? await runRetryJob(options)
          : job === "monitor"
            ? await runMonitor(options)
            : job === "closing-soon"
              ? await runClosingSoon(options)
              : job === "expire"
                ? await runExpire(options)
                : await runEngine(options);

  /* One invocation cannot finish a backlog: a single candidate needs a fetch, a model call
   * and eight checks, and the platform caps us at 60 seconds. So when work remains, this
   * run asks for another one after it has responded. Bounded, because a runaway chain is
   * just a bill. */
  const round = Number(url.searchParams.get("round") ?? "0") || 0;
  const pending = Number(run.counters.deferredForBudget ?? 0) + Number(run.counters.skippedClaimed ?? 0);
  const canChain =
    (job === "extract" || job === "run") &&
    run.ok &&
    pending > 0 &&
    round < MAX_ROUNDS &&
    Boolean(process.env.CRON_SECRET);

  if (canChain) {
    /* Chained rounds only process. Discovery is the daily job's business; repeating it
     * inside a chain adds thirty candidates per round and outruns the queue it is meant
     * to drain. */
    const next = new URL(`/api/engine/extract/`, url.origin);
    for (const [key, value] of url.searchParams) {
      /* `kick` is dropped: it is the traffic cooldown marker, and a chained round is not
       * traffic. Copying it made every follow-up round answer "cooldown" and stop. */
      if (key === "round" || key === "kick") continue;
      next.searchParams.set(key, value);
    }
    next.searchParams.set("round", String(round + 1));
    const secret = process.env.CRON_SECRET as string;
    try {
      after(async () => {
        try {
          await fetch(next.toString(), {
            headers: { authorization: `Bearer ${secret}` },
            cache: "no-store",
          });
        } catch {
          /* the schedule will pick the rest up */
        }
      });
    } catch {
      /* `after` is unavailable outside a request scope; nothing to do */
    }
  }

  return NextResponse.json(
    {
      ok: run.ok,
      job,
      round,
      chained: canChain,
      pending,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      durationMs: Date.now() - started,
      counters: run.counters,
      published: run.published,
      rejected: run.rejected.length,
      quarantined: run.quarantined.length,
      errors: run.errors.slice(0, 5),
    },
    { status: run.ok ? 200 : 500 },
  );
}

export async function GET(request: Request, context: { params: Promise<{ job: string }> }) {
  return handle(request, context);
}

export async function POST(request: Request, context: { params: Promise<{ job: string }> }) {
  return handle(request, context);
}
