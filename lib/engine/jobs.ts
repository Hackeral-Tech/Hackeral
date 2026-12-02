/* Job wrappers.
 *
 * `run.ts` holds the engine; this file decides how each job is locked, budgeted and
 * recorded. Keeping the two apart is what lets the same engine run from a Vercel cron, a
 * GitHub Action, an admin button or a test without three copies of the scheduling logic. */

import type { RunOptions } from "./run";
import {
  runClosingSoon,
  runDiscovery,
  runEngine,
  runExpire,
  runMonitor,
  runProcessing,
  runRetries,
  withJob,
} from "./run";

export type { EngineRunResult, RunOptions } from "./run";

/** Find new candidates from the query plan. */
export function runDiscoverJob(options: RunOptions = {}) {
  return withJob("discover", options, (scoped) => runDiscovery(scoped));
}

/** Extract, verify, score and settle candidates that are waiting. */
export function runExtractJob(options: RunOptions = {}) {
  return withJob("extract", options, (scoped) => runProcessing(scoped));
}

/** Re-attempt candidates that failed or were quarantined and are due. */
export function runRetryJob(options: RunOptions = {}) {
  return withJob("retry", options, (scoped) => runRetries(scoped));
}

/** Revisit published opportunities and record what changed. */
export function runMonitorJob(options: RunOptions = {}) {
  return withJob("monitor", options, (scoped) => runMonitor(scoped));
}

/** Recompute lifecycle for everything published. */
export function runClosingSoonJob(options: RunOptions = {}) {
  return withJob("closing_soon", options, (scoped) => runClosingSoon(scoped));
}

/** Move finished and expired opportunities out of the "accepting applications" state. */
export function runExpireJob(options: RunOptions = {}) {
  return withJob("expire", options, (scoped) => runExpire(scoped));
}

/** Discovery plus processing in one call; this is the admin "run engine now" path. */
export { runEngine };
export {
  runMonitor,
  runClosingSoon,
  runExpire,
  runDiscovery,
  runProcessing,
  runRetries,
};
