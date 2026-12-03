/* Firestore access for the engine.
 *
 * One module owns every read and write so the pipeline never talks to Firestore directly.
 * Two things are load-bearing:
 *
 *   - a candidate's document id is the hash of its canonical URL, so "have we seen this
 *     page?" is a `get`, not a query, and two workers cannot create the same candidate;
 *   - job locks are taken in a transaction, so a cron retry and a manual run cannot both
 *     process the same candidate. */

import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { DEFAULT_ENGINE_CONFIG, mergeEngineConfig } from "./config";
import type {
  CandidateDoc,
  CandidateStatus,
  DecisionRecord,
  EngineConfig,
  JobKind,
  JobRun,
  ScoreBreakdown,
  VerificationModule,
} from "./types";
import type { DuplicateHint } from "./verify/shared";
import { canonicalizeUrl, sha256 } from "./url";

export const COLLECTIONS = {
  candidates: "discoveryCandidates",
  verificationResults: "verificationResults",
  logs: "verificationLogs",
  jobs: "discoveryJobs",
  config: "engineConfig",
  usage: "engineUsage",
  organisers: "organisers",
  events: "events",
  state: "engineState",
  runs: "runs",
} as const;

export type Db = Firestore;

export const nowIso = () => new Date().toISOString();

export function candidateIdFor(rawUrl: string): string {
  return sha256(canonicalizeUrl(rawUrl)).slice(0, 40);
}

/* ------------------------------------------------------------------ config ---- */

export async function getEngineConfig(db: Db): Promise<EngineConfig> {
  try {
    const doc = await db.collection(COLLECTIONS.config).doc("config").get();
    if (!doc.exists) return { ...DEFAULT_ENGINE_CONFIG, weights: { ...DEFAULT_ENGINE_CONFIG.weights } };
    return mergeEngineConfig(doc.data() as Partial<EngineConfig>);
  } catch {
    return { ...DEFAULT_ENGINE_CONFIG, weights: { ...DEFAULT_ENGINE_CONFIG.weights } };
  }
}

export async function saveEngineConfig(db: Db, patch: Partial<EngineConfig>): Promise<EngineConfig> {
  const current = await getEngineConfig(db);
  const next = mergeEngineConfig({ ...current, ...patch });
  await db.collection(COLLECTIONS.config).doc("config").set(
    { ...next, updatedAt: nowIso() },
    { merge: true },
  );
  return next;
}

/* -------------------------------------------------------------- candidates ---- */

export type DiscoveryInput = {
  url: string;
  originalUrl: string;
  domain: string;
  title: string;
  snippet: string;
  provider: string;
  query: string;
  category: string;
  fingerprint: string;
  discoveryScore: number;
};

/**
 * Record a discovery. Returns `created: false` when the canonical URL is already known,
 * merging the new query into the existing candidate's attribution instead of duplicating.
 */
export async function upsertDiscoveredCandidate(
  db: Db,
  input: DiscoveryInput,
): Promise<{ created: boolean; id: string }> {
  const id = candidateIdFor(input.url);
  const ref = db.collection(COLLECTIONS.candidates).doc(id);

  return db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const at = nowIso();

    if (existing.exists) {
      const data = existing.data() as Partial<CandidateDoc> | undefined;
      const queries = new Set<string>([...(data?.queries ?? []), input.query].filter(Boolean));
      tx.set(
        ref,
        {
          queries: [...queries],
          lastSeenAt: at,
          updatedAt: at,
          discoveryScore: Math.max(Number(data?.discoveryScore ?? 0), input.discoveryScore),
        },
        { merge: true },
      );
      return { created: false, id };
    }

    const doc: CandidateDoc = {
      url: canonicalizeUrl(input.url),
      originalUrl: input.originalUrl,
      domain: input.domain,
      title: input.title,
      snippet: input.snippet,
      provider: input.provider,
      query: input.query,
      queries: [input.query],
      category: input.category,
      status: "discovered",
      fingerprint: input.fingerprint,
      contentFingerprint: null,
      discoveryScore: input.discoveryScore,
      attempts: 0,
      lastAttemptAt: null,
      nextAttemptAt: null,
      rejectionReason: null,
      quarantineReason: null,
      publishedEventId: null,
      publishedCode: null,
      duplicateOfEventId: null,
      extracted: null,
      sources: [],
      score: null,
      scoreBreakdown: null,
      decision: null,
      verificationIds: [],
      createdAt: at,
      updatedAt: at,
    };

    tx.set(ref, doc);
    return { created: true, id };
  });
}

export async function getCandidate(db: Db, id: string): Promise<CandidateDoc | null> {
  const doc = await db.collection(COLLECTIONS.candidates).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...(doc.data() as CandidateDoc) };
}

export async function updateCandidate(db: Db, id: string, patch: Partial<CandidateDoc>): Promise<void> {
  await db.collection(COLLECTIONS.candidates).doc(id).set({ ...patch, updatedAt: nowIso() }, { merge: true });
}

/** Fetch by status, newest first. Sorting happens in memory so no composite index is needed. */
export async function listCandidates(
  db: Db,
  statuses: CandidateStatus[],
  limit = 200,
): Promise<CandidateDoc[]> {
  const chunks: CandidateDoc[] = [];
  const wanted = statuses.length ? statuses : ["discovered"];
  // Firestore `in` accepts up to 30 values; statuses are never that many.
  const snap = await db
    .collection(COLLECTIONS.candidates)
    .where("status", "in", wanted.slice(0, 30))
    .limit(limit)
    .get();
  for (const doc of snap.docs) chunks.push({ id: doc.id, ...(doc.data() as CandidateDoc) });
  return chunks.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
}

/** Statuses that mean the work is over, one way or another. */
export const TERMINAL_STATUSES: CandidateStatus[] = ["published", "rejected", "duplicate"];

/** Statuses that mean a worker picked this up and has not finished with it yet. */
export const IN_FLIGHT_STATUSES: CandidateStatus[] = ["extracting", "verifying", "scoring"];

/** How long a claim may sit before we assume the worker died. */
export const CLAIM_STALE_MS = 10 * 60_000;

export function isStaleClaim(
  candidate: Pick<CandidateDoc, "status" | "lastAttemptAt">,
  now = Date.now(),
): boolean {
  if (!IN_FLIGHT_STATUSES.includes(candidate.status)) return false;
  const last = candidate.lastAttemptAt ? Date.parse(candidate.lastAttemptAt) : 0;
  return !last || now - last > CLAIM_STALE_MS;
}

/**
 * Take exclusive ownership of a candidate for processing.
 *
 * Two rules matter here, and both were learned the hard way:
 *
 *  - a candidate left in `verifying` because the function was killed mid-run is ours to
 *    reclaim, not evidence about the opportunity, so reclaiming it must not spend one of
 *    its attempts;
 *  - a claim held by a live worker is never touched.
 */
export async function claimCandidate(
  db: Db,
  id: string,
  maxAttempts: number,
): Promise<CandidateDoc | null> {
  const ref = db.collection(COLLECTIONS.candidates).doc(id);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const data = snap.data() as CandidateDoc;

    if (TERMINAL_STATUSES.includes(data.status)) return null;

    const inFlight = IN_FLIGHT_STATUSES.includes(data.status);
    if (inFlight && !isStaleClaim(data)) return null;
    if (!inFlight && (data.attempts ?? 0) >= maxAttempts) return null;

    const at = nowIso();
    const claimed: Partial<CandidateDoc> = {
      status: "extracting",
      /* A crash mid-flight does not count against the candidate. */
      attempts: inFlight ? (data.attempts ?? 0) : (data.attempts ?? 0) + 1,
      lastAttemptAt: at,
      updatedAt: at,
    };
    tx.set(ref, claimed, { merge: true });
    return { ...data, ...claimed, id };
  });
}

/** Backoff for the next attempt, according to the configured ladder. */
export function nextAttempt(attempts: number, config: EngineConfig): string {
  const ladder = config.retryBackoffMinutes.length
    ? config.retryBackoffMinutes
    : [30, 180, 720];
  const minutes = ladder[Math.min(attempts - 1, ladder.length - 1)] ?? 720;
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

export async function listDueRetries(db: Db, config: EngineConfig, limit = 50): Promise<CandidateDoc[]> {
  const due = [...(await listCandidates(db, ["failed", "quarantined"], limit)), ...(await listCandidates(db, ["discovered"], limit))];
  const cutoff = Date.now();
  return due
    .filter((candidate) => {
      if (!candidate.nextAttemptAt) return (candidate.attempts ?? 0) > 0;
      return Date.parse(candidate.nextAttemptAt) <= cutoff;
    })
    .filter((candidate) => (candidate.attempts ?? 0) < config.maxAttempts)
    .slice(0, limit);
}

/* ------------------------------------------------------------- verification ---- */

export async function saveVerification(input: {
  db: Db;
  candidateId: string;
  url: string;
  modules: VerificationModule[];
  breakdown: ScoreBreakdown;
  decision: DecisionRecord;
}): Promise<string> {
  const at = nowIso();
  const ref = await input.db.collection(COLLECTIONS.verificationResults).add({
    candidateId: input.candidateId,
    url: input.url,
    modules: input.modules,
    breakdown: input.breakdown,
    decision: input.decision,
    ranAt: at,
  });
  return ref.id;
}

export type VerificationRow = { id: string; ranAt?: string } & Record<string, unknown>;

export async function listVerificationResults(
  db: Db,
  candidateId: string,
  limit = 5,
): Promise<VerificationRow[]> {
  const snap = await db
    .collection(COLLECTIONS.verificationResults)
    .where("candidateId", "==", candidateId)
    .limit(limit)
    .get();
  return snap.docs
    .map((doc) => Object.assign({ id: doc.id }, doc.data()) as VerificationRow)
    .sort((a, b) => String(b.ranAt ?? "").localeCompare(String(a.ranAt ?? "")));
}

export type LogEntry = {
  candidateId?: string | null;
  eventId?: string | null;
  stage: string;
  status: string;
  message: string;
  detail?: Record<string, unknown>;
};

export async function log(db: Db, entry: LogEntry): Promise<void> {
  try {
    await db.collection(COLLECTIONS.logs).add({ ...entry, at: nowIso() });
  } catch {
    /* logging must never break the pipeline */
  }
}

/* ------------------------------------------------------------ dedupe inputs ---- */

export async function listExistingHints(db: Db, limit = 500): Promise<DuplicateHint[]> {
  const snap = await db
    .collection(COLLECTIONS.events)
    .where("status", "==", "published")
    .limit(limit)
    .get();
  return snap.docs.map((doc) => {
    const data = doc.data();
    return {
      eventId: doc.id,
      code: String(data.code ?? ""),
      title: String(data.title ?? ""),
      organiserName: data.organizer?.name ?? null,
      start: data.start ?? null,
      applicationUrl: data.applyUrl ?? null,
      sourceUrl: data.sourceUrl ?? null,
      description: Array.isArray(data.description) ? data.description.join(" ") : String(data.summary ?? ""),
    };
  });
}

export async function listKnownImageHashes(
  db: Db,
  limit = 300,
): Promise<Array<{ hash: string; eventId: string }>> {
  const snap = await db
    .collection(COLLECTIONS.events)
    .where("status", "==", "published")
    .limit(limit)
    .get();
  const out: Array<{ hash: string; eventId: string }> = [];
  for (const doc of snap.docs) {
    const hash = doc.data().imageHash;
    if (typeof hash === "string" && hash) out.push({ hash, eventId: doc.id });
  }
  return out;
}

/* -------------------------------------------------------------------- jobs ---- */

export type JobState = {
  kind: JobKind;
  lockedUntil: string | null;
  lockedBy: string | null;
  lastRunAt: string | null;
  lastStatus: string | null;
};

/**
 * Take the job lock. Returns a release token, or null when the job is already running.
 * The lock is a timestamp, not a boolean, so a crashed worker cannot wedge the schedule.
 */
export async function acquireJobLock(
  db: Db,
  kind: JobKind,
  ttlMs = 4 * 60_000,
): Promise<string | null> {
  const ref = db.collection(COLLECTIONS.jobs).doc(kind);
  const token = `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? (snap.data() as Partial<JobState>) : null;
    const lockedUntil = data?.lockedUntil ? Date.parse(data.lockedUntil) : 0;

    if (lockedUntil && lockedUntil > Date.now()) return null;

    tx.set(
      ref,
      {
        kind,
        lockedUntil: new Date(Date.now() + ttlMs).toISOString(),
        lockedBy: token,
        updatedAt: nowIso(),
      },
      { merge: true },
    );
    return token;
  });
}

export async function releaseJobLock(db: Db, kind: JobKind, token: string, status: string): Promise<void> {
  const ref = db.collection(COLLECTIONS.jobs).doc(kind);
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const data = snap.data() as Partial<JobState>;
      if (data.lockedBy !== token) return;
      tx.set(
        ref,
        { lockedUntil: null, lockedBy: null, lastStatus: status, lastRunAt: nowIso(), updatedAt: nowIso() },
        { merge: true },
      );
    });
  } catch {
    /* the lock expires on its own */
  }
}

export async function recordJobRun(db: Db, run: JobRun): Promise<void> {
  try {
    await db.collection(COLLECTIONS.jobs).doc(run.kind).collection(COLLECTIONS.runs).add(run);
    await db.collection(COLLECTIONS.jobs).doc(run.kind).set(
      {
        kind: run.kind,
        lastRunAt: run.finishedAt,
        lastStatus: run.ok ? "ok" : "error",
        lastCounters: run.counters,
      },
      { merge: true },
    );
  } catch {
    /* a missing run log is not worth failing the run */
  }
}

export async function listJobs(db: Db): Promise<Array<JobState & { lastCounters?: Record<string, number> }>> {
  const snap = await db.collection(COLLECTIONS.jobs).limit(50).get();
  return snap.docs.map((doc) => ({ ...(doc.data() as JobState), kind: doc.data().kind ?? (doc.id as JobKind) }));
}

export async function listJobRuns(db: Db, limit = 20): Promise<JobRun[]> {
  const kinds: JobKind[] = ["discover", "extract", "verify", "retry", "monitor", "closing_soon", "expire"];
  const runs: JobRun[] = [];
  for (const kind of kinds) {
    const snap = await db
      .collection(COLLECTIONS.jobs)
      .doc(kind)
      .collection(COLLECTIONS.runs)
      .limit(limit)
      .get();
    for (const doc of snap.docs) runs.push(doc.data() as JobRun);
  }
  return runs.sort((a, b) => String(b.startedAt ?? "").localeCompare(String(a.startedAt ?? ""))).slice(0, limit);
}

/* ------------------------------------------------------------------- state ---- */

export async function getQueryCursor(db: Db): Promise<number> {
  try {
    const doc = await db.collection(COLLECTIONS.state).doc("cursor").get();
    return Number(doc.data()?.queryCursor ?? 0) || 0;
  } catch {
    return 0;
  }
}

export async function setQueryCursor(db: Db, cursor: number): Promise<void> {
  try {
    await db.collection(COLLECTIONS.state).doc("cursor").set({ queryCursor: cursor, updatedAt: nowIso() }, { merge: true });
  } catch {
    /* cursor drift only affects query rotation */
  }
}

/* ------------------------------------------------------------------- usage ---- */

export function usageDocId(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export type UsageDelta = {
  provider: string;
  requests?: number;
  costDollars?: number;
  promptTokens?: number;
  outputTokens?: number;
  errors?: number;
};

/** API consumption, per day, per provider. The dashboard reads this to warn about quotas. */
export async function recordUsage(db: Db, deltas: UsageDelta[]): Promise<void> {
  if (!deltas.length) return;
  const id = usageDocId();
  const ref = db.collection(COLLECTIONS.usage).doc(id);

  /* Nested maps rather than dotted keys: `set(..., {merge:true})` merges maps deeply, so
   * two providers writing the same day do not erase each other. */
  const providers: Record<string, Record<string, unknown>> = {};
  for (const delta of deltas) {
    const bucket = (providers[delta.provider] ??= {});
    if (delta.requests) bucket.requests = FieldValue.increment(delta.requests);
    if (delta.costDollars) bucket.costDollars = FieldValue.increment(delta.costDollars);
    if (delta.promptTokens) bucket.promptTokens = FieldValue.increment(delta.promptTokens);
    if (delta.outputTokens) bucket.outputTokens = FieldValue.increment(delta.outputTokens);
    if (delta.errors) bucket.errors = FieldValue.increment(delta.errors);
  }

  try {
    await ref.set({ date: id, updatedAt: nowIso(), providers }, { merge: true });
  } catch {
    /* usage accounting is best-effort */
  }
}

export async function getUsage(db: Db, days = 7): Promise<Array<Record<string, unknown>>> {
  const out: Array<Record<string, unknown>> = [];
  for (let i = 0; i < days; i += 1) {
    const date = new Date(Date.now() - i * 86_400_000);
    const id = usageDocId(date);
    const doc = await db.collection(COLLECTIONS.usage).doc(id).get();
    out.push({ date: id, ...(doc.data() ?? {}) });
  }
  return out;
}

/* ---------------------------------------------------------------- dashboard ---- */

export type EngineStats = {
  totalDiscoveries: number;
  discoveriesToday: number;
  /** Published and still open — what a visitor can actually find on the site today. */
  liveNow: number;
  published: number;
  rejected: number;
  quarantined: number;
  duplicates: number;
  failed: number;
  /** Discovered but not picked up by a worker yet. */
  queued: number;
  /** A worker is holding it right now (or died holding it). */
  inFlight: number;
  /** Every status, for the dashboard's honesty about where things sit. */
  statusCounts: Record<string, number>;
  averageScore: number;
  upcomingDeadlines: Array<{ code: string; title: string; deadline: string; daysLeft: number }>;
  recentPublishes: Array<{ code: string; title: string; at: string; city: string }>;
  lastRuns: JobRun[];
};

function startOfTodayIso(): string {
  return `${nowIso().slice(0, 10)}T00:00:00.000Z`;
}

/**
 * Everything the overview needs, from small capped reads. This is an admin page that loads
 * on demand, not a hot path, but it still must not scan a collection.
 */
export async function getEngineStats(db: Db): Promise<EngineStats> {
  const [candidates, publishedSnap, runs] = await Promise.all([
    db.collection(COLLECTIONS.candidates).limit(1_000).get(),
    db.collection(COLLECTIONS.events).where("status", "==", "published").limit(500).get(),
    listJobRuns(db, 10).catch(() => [] as JobRun[]),
  ]);

  const today = startOfTodayIso();
  const statusCounts: Record<string, number> = {};
  let discoveriesToday = 0;
  const scores: number[] = [];

  for (const doc of candidates.docs) {
    const data = doc.data();
    if (String(data.createdAt ?? "") >= today) discoveriesToday += 1;
    if (typeof data.score === "number") scores.push(data.score);
    const status = String(data.status ?? "unknown");
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  }

  const countOf = (...statuses: CandidateStatus[]) =>
    statuses.reduce((sum, status) => sum + (statusCounts[status] ?? 0), 0);

  const now = new Date();
  const upcomingAll = publishedSnap.docs
    .map((doc) => {
      const data = doc.data();
      const deadline = String(data.deadline ?? "");
      const daysLeft = deadline
        ? Math.ceil((Date.parse(`${deadline}T23:59:59Z`) - now.getTime()) / 86_400_000)
        : Number.NaN;
      return { code: String(data.code ?? ""), title: String(data.title ?? ""), deadline, daysLeft };
    })
    .filter((event) => Number.isFinite(event.daysLeft) && event.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const upcoming = upcomingAll.slice(0, 8);

  const recentPublishes = publishedSnap.docs
    .map((doc) => {
      const data = doc.data();
      return {
        code: String(data.code ?? ""),
        title: String(data.title ?? ""),
        at: String(data.publishedAt ?? data.createdAt ?? ""),
        city: String(data.city ?? ""),
      };
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  return {
    totalDiscoveries: candidates.size,
    discoveriesToday,
    /* Live is published *and* still open — the only number that matches the public site. */
    liveNow: upcomingAll.length,
    published: countOf("published"),
    rejected: countOf("rejected"),
    quarantined: countOf("quarantined"),
    duplicates: countOf("duplicate"),
    failed: countOf("failed"),
    queued: countOf("discovered"),
    inFlight: countOf("extracting", "verifying", "scoring"),
    statusCounts,
    averageScore: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0,
    upcomingDeadlines: upcoming,
    recentPublishes,
    lastRuns: runs,
  };
}
