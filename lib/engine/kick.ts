/* Keeping the engine moving without anyone asking.
 *
 * The platform gives a scheduled function one run a day on the free plan, which is not
 * enough to work through a backlog. So the site itself is the trigger: when a page is
 * rendered, the engine is asked to advance *after* the response is sent. The protected job
 * endpoint decides whether there is anything to do, takes its lock, and declines politely
 * if another run is already going.
 *
 * Nobody has to press anything. Traffic makes the directory grow, and the daily cron
 * guarantees progress even on a quiet day. */

import { after } from "next/server";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://hackeral.tech").replace(/\/$/, "");

/**
 * Fire-and-forget. Returns whether a request was scheduled, never a result: the render must
 * not wait for the engine.
 *
 * The default job is `extract`: a visit should move the queue forward, not go looking for
 * more pages to queue. Discovery belongs to the schedule.
 */
export function kickEngine(reason: string, job: "run" | "extract" = "extract"): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  try {
    after(async () => {
      try {
        await fetch(`${BASE}/api/engine/${job}/?limit=4&round=1&kick=${encodeURIComponent(reason)}`, {
          headers: { authorization: `Bearer ${secret}` },
          cache: "no-store",
        });
      } catch {
        /* the cron will pick it up */
      }
    });
    return true;
  } catch {
    /* not inside a request scope (tests, scripts) */
    return false;
  }
}
