/* The engine loop.
 *
 *   discover -> candidate -> extract -> verify -> score -> decide -> publish
 *
 * Each stage writes its own state so a run can be interrupted at any point and the next
 * run continues from where this one stopped. Nothing here decides anything on its own: the
 * verifiers report, the scorer adds up, the decider rules. */

import type { Firestore } from "firebase-admin/firestore";
import { completeness, extractOpportunity } from "./extract";
import { fetchPage, type FetchedPage } from "./fetch";
import { decide } from "./decide";
import { lifecycleFor } from "./lifecycle";
import { publishOpportunity, retractOpportunity, saveVersion } from "./publish";
import { planQueries, prefilter, selectQueries } from "./queries";
import { scoreOpportunity } from "./score";
import { searchAll } from "./providers";
import {
  COLLECTIONS,
  acquireJobLock,
  claimCandidate,
  getEngineConfig,
  getQueryCursor,
  getCandidate,
  listCandidates,
  listDueRetries,
  listExistingHints,
  listKnownImageHashes,
  log,
  nextAttempt,
  nowIso,
  recordJobRun,
  recordUsage,
  releaseJobLock,
  saveVerification,
  setQueryCursor,
  updateCandidate,
  upsertDiscoveredCandidate,
  IN_FLIGHT_STATUSES,
  isStaleClaim,
  type Db,
} from "./store";
import { runVerification } from "./verify";
import { QUEUEABLE_STATUSES } from "./types";
import type {
  CandidateDoc,
  EngineConfig,
  ExtractedOpportunity,
  JobKind,
  JobRun,
  SourceRecord,
} from "./types";
import {
  canonicalizeUrl,
  candidateFingerprint,
  contentFingerprint,
  domainOf,
  eventFingerprint,
  isSocialUrl,
  lagosToday,
} from "./url";

export type RunOptions = {
  db?: Firestore;
  config?: EngineConfig;
  timeBudgetMs?: number;
  maxQueries?: number;
  maxCandidates?: number;
  /** Skip the Next.js cache revalidation (tests, CLI). */
  revalidate?: boolean;
};

export type StageCounters = Record<string, number>;

export type EngineRunResult = {
  ok: boolean;
  startedAt: string;
  finishedAt: string;
  counters: StageCounters;
  errors: string[];
  published: Array<{ code: string; title: string; city: string; url: string }>;
  rejected: Array<{ url: string; reason: string }>;
  quarantined: Array<{ url: string; reason: string }>;
  durationMs: number;
};

function freshResult(): EngineRunResult {
  return {
    ok: true,
    startedAt: nowIso(),
    finishedAt: "",
    counters: {},
    errors: [],
    published: [],
    rejected: [],
    quarantined: [],
    durationMs: 0,
  };
}

function bump(result: EngineRunResult, key: string, by = 1) {
  result.counters[key] = (result.counters[key] ?? 0) + by;
}

class Budget {
  private readonly endsAt: number;

  constructor(ms: number) {
    this.endsAt = Date.now() + ms;
  }

  get exhausted(): boolean {
    return Date.now() >= this.endsAt;
  }

  get leftMs(): number {
    return Math.max(0, this.endsAt - Date.now());
  }
}

/** A page retrieved by the engine, recorded as a source. */
export function toSourceRecord(
  page: FetchedPage,
  input: { provider: string; queries: string[]; title: string; publishedAt?: string | null },
): SourceRecord {
  return {
    url: canonicalizeUrl(page.finalUrl) || page.finalUrl,
    originalUrl: page.requestedUrl,
    domain: domainOf(page.finalUrl),
    title: page.title || input.title,
    publishedAt: input.publishedAt ?? null,
    retrievedAt: page.fetchedAt,
    provider: input.provider,
    queries: input.queries,
    httpStatus: page.status,
    contentType: page.contentType,
    textFingerprint: contentFingerprint(page.text),
    imageUrl: page.imageUrl,
    links: page.links.slice(0, 60),
    textExcerpt: page.text.slice(0, 4_000),
  };
}

/* ------------------------------------------------------------------ discovery ---- */

export async function runDiscovery(options: RunOptions = {}): Promise<EngineRunResult> {
  const result = freshResult();
  if (!options.db) {
    result.ok = false;
    result.errors.push("Firestore is not configured");
    return finish(result);
  }
  const db = options.db;
  const config = options.config ?? (await getEngineConfig(db));
  const budget = new Budget(options.timeBudgetMs ?? config.timeBudgetMs);

  const plan = planQueries(config.categories);
  const cursor = await getQueryCursor(db);
  const { selected, nextCursor } = selectQueries(plan, options.maxQueries ?? config.maxQueriesPerRun, cursor);

  for (const planned of selected) {
    if (budget.exhausted) break;

    const outcome = await searchAll(planned.query, { numResults: 10 });
    bump(result, "queriesRun");
    bump(result, "resultsReturned", outcome.results.length);

    if (outcome.costDollars > 0) {
      await recordUsage(db, [{ provider: "exa", requests: 1, costDollars: outcome.costDollars }]);
    } else {
      await recordUsage(db, [{ provider: "exa", requests: 1, errors: outcome.errors.length }]);
    }
    if (outcome.errors.length) result.errors.push(...outcome.errors.slice(0, 2));

    for (const raw of outcome.results) {
      const canonical = canonicalizeUrl(raw.url);
      if (!canonical) {
        bump(result, "skippedInvalidUrl");
        continue;
      }

      const host = domainOf(canonical);
      if (config.excludedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
        bump(result, "skippedExcludedDomain");
        continue;
      }
      if (isSocialUrl(canonical)) {
        // Social posts are discovery hints, not publishable sources: the engine cannot
        // verify an Instagram caption the way it verifies a page.
        bump(result, "skippedSocial");
        continue;
      }

      const gate = prefilter(raw.title, raw.text || raw.url, planned.category);
      if (!gate.keep) {
        bump(result, "skippedPrefilter");
        continue;
      }

      const created = await upsertDiscoveredCandidate(db, {
        url: canonical,
        originalUrl: raw.url,
        domain: host,
        title: raw.title,
        snippet: raw.text.slice(0, 600),
        provider: raw.provider,
        query: planned.query,
        category: planned.category,
        fingerprint: candidateFingerprint(canonical, raw.title),
        discoveryScore: Math.min(
          1,
          (raw.title.toLowerCase().includes("hackathon") ? 0.4 : 0.2) +
            (gate.signal ? 0.3 : 0) +
            (config.trustedDomains.some((trusted) => host.endsWith(trusted)) ? 0.3 : 0),
        ),
      });

      if (created.created) {
        bump(result, "newCandidates");
        await log(db, {
          candidateId: created.id,
          stage: "discover",
          status: "discovered",
          message: `Discovered "${raw.title || canonical}" for ${planned.query}.`,
          detail: { provider: raw.provider, category: planned.category },
        });
      } else {
        bump(result, "duplicateDiscoveries");
      }
    }
  }

  await setQueryCursor(db, nextCursor);
  bump(result, "queriesPlanned", selected.length);
  return finish(result);
}

/* ----------------------------------------------------------------- processing ---- */

/** Fetch, extract, verify, score and settle one candidate. */
export async function processCandidate(input: {
  db: Db;
  candidate: CandidateDoc;
  config: EngineConfig;
  today?: string;
  revalidate?: boolean;
}): Promise<{ outcome: "published" | "rejected" | "quarantined" | "duplicate" | "failed"; reason?: string; code?: string }> {
  const { db, candidate, config } = input;
  const today = input.today ?? lagosToday();
  const id = candidate.id!;

  /* 1. Fetch the page. A failure here is a retry, not a judgement. */
  await updateCandidate(db, id, { status: "verifying" });
  const page = await fetchPage(candidate.url, { timeoutMs: Math.min(15_000, config.timeBudgetMs) });

  if (!page.ok || page.text.length < 80) {
    const reason = page.error ?? "page had no readable text";
    await updateCandidate(db, id, {
      status: "failed",
      rejectionReason: null,
      quarantineReason: null,
      nextAttemptAt: nextAttempt(candidate.attempts ?? 1, config),
    });
    await log(db, { candidateId: id, stage: "fetch", status: "failed", message: reason });
    return { outcome: "failed", reason };
  }

  const source = toSourceRecord(page, {
    provider: candidate.provider,
    queries: candidate.queries,
    title: candidate.title,
  });

  /* 2. Extract. */
  const extraction = await extractOpportunity({ page, category: candidate.category, hint: candidate.query });

  if (!extraction.ok) {
    const retryable = extraction.retryable && (candidate.attempts ?? 1) < config.maxAttempts;
    await updateCandidate(db, id, {
      status: retryable ? "failed" : "rejected",
      rejectionReason: retryable ? null : `extraction failed: ${extraction.error}`,
      nextAttemptAt: retryable ? nextAttempt(candidate.attempts ?? 1, config) : null,
      sources: [...(candidate.sources ?? []), source],
      contentFingerprint: source.textFingerprint,
    });
    if (extraction.usage) {
      await recordUsage(db, [
        {
          provider: "gemini",
          requests: 1,
          promptTokens: extraction.usage.promptTokens,
          outputTokens: extraction.usage.outputTokens,
          errors: retryable ? 1 : 0,
        },
      ]);
    }
    await log(db, {
      candidateId: id,
      stage: "extract",
      status: retryable ? "retry" : "rejected",
      message: extraction.error,
    });
    return { outcome: retryable ? "failed" : "rejected", reason: extraction.error };
  }

  const extracted = extraction.extracted;
  await recordUsage(db, [
    {
      provider: "gemini",
      requests: 1,
      promptTokens: extraction.usage.promptTokens,
      outputTokens: extraction.usage.outputTokens,
    },
  ]);

  /* Carry the source and the extraction forward. `candidate` is the document as it was
   * claimed; publishing must see the page we actually fetched, or no evidence is saved. */
  const enriched: CandidateDoc = {
    ...candidate,
    extracted,
    sources: [...(candidate.sources ?? []), source],
    contentFingerprint: source.textFingerprint,
  };

  await updateCandidate(db, id, {
    status: "verifying",
    extracted: enriched.extracted,
    sources: enriched.sources,
    contentFingerprint: enriched.contentFingerprint,
  });

  /* 3. Verify. */
  const [existing, knownImageHashes] = await Promise.all([
    listExistingHints(db).catch(() => []),
    listKnownImageHashes(db).catch(() => []),
  ]);

  const modules = await runVerification({
    extracted,
    page,
    sources: [page],
    config,
    today,
    existing,
    knownImageHashes,
  });

  /* 4. Score, deterministically. */
  const breakdown = scoreOpportunity({ extracted, modules, config });

  /* 5. Decide. */
  const decision = decide({ score: breakdown.total, modules, config });

  const verificationId = await saveVerification({
    db,
    candidateId: id,
    url: candidate.url,
    modules,
    breakdown,
    decision,
  });

  const verificationIds = [...(candidate.verificationIds ?? []), verificationId];

  /* 6. Settle. */
  if (decision.decision === "publish") {
    const published = await publishOpportunity({
      db,
      candidate: enriched,
      extracted,
      modules,
      breakdown,
      decision,
      config,
      today,
      revalidate: input.revalidate,
    });

    await updateCandidate(db, id, {
      status: published.ok ? "published" : "quarantined",
      score: breakdown.total,
      scoreBreakdown: breakdown,
      decision,
      verificationIds,
      quarantineReason: published.ok ? null : `publishing failed: ${published.error}`,
      nextAttemptAt: published.ok ? null : nextAttempt(config.maxAttempts, config),
    });

    if (!published.ok) return { outcome: "quarantined", reason: published.error };
    return { outcome: "published", code: published.code };
  }

  if (decision.decision === "duplicate") {
    const duplicateOf = modules
      .find((module) => module.id === "duplicate")
      ?.data?.duplicateOf as { eventId: string; code: string } | undefined;

    /* Merge the corroborating source onto the existing listing rather than creating one. */
    if (duplicateOf?.eventId) {
      try {
        await db
          .collection(COLLECTIONS.events)
          .doc(duplicateOf.eventId)
          .collection("sources")
          .add({ ...source, savedAt: nowIso(), mergedFrom: id });
      } catch {
        /* the merge is best-effort; the duplicate is still recorded */
      }
    }

    await updateCandidate(db, id, {
      status: "duplicate",
      score: breakdown.total,
      scoreBreakdown: breakdown,
      decision,
      verificationIds,
      duplicateOfEventId: duplicateOf?.eventId ?? null,
      nextAttemptAt: null,
    });

    await log(db, {
      candidateId: id,
      stage: "decide",
      status: "duplicate",
      message: `Merged as a duplicate of ${duplicateOf?.code ?? "an existing listing"}.`,
    });
    return { outcome: "duplicate", reason: decision.reasons[0] };
  }

  if (decision.decision === "reject") {
    await updateCandidate(db, id, {
      status: "rejected",
      score: breakdown.total,
      scoreBreakdown: breakdown,
      decision,
      verificationIds,
      rejectionReason: decision.reasons.join(" "),
      nextAttemptAt: null,
    });
    await log(db, {
      candidateId: id,
      stage: "decide",
      status: "rejected",
      message: decision.reasons.join(" "),
      detail: { blocking: decision.blocking, score: breakdown.total },
    });
    return { outcome: "rejected", reason: decision.reasons[0] };
  }

  await updateCandidate(db, id, {
    status: "quarantined",
    score: breakdown.total,
    scoreBreakdown: breakdown,
    decision,
    verificationIds,
    quarantineReason: decision.reasons.join(" "),
    nextAttemptAt: new Date(Date.now() + config.retryAfterHours * 3_600_000).toISOString(),
  });
  await log(db, {
    candidateId: id,
    stage: "decide",
    status: "quarantined",
    message: decision.reasons.join(" "),
    detail: { blocking: decision.blocking, score: breakdown.total },
  });

  return { outcome: "quarantined", reason: decision.reasons[0] };
}

export async function runProcessing(options: RunOptions & { candidateIds?: string[] } = {}): Promise<EngineRunResult> {
  const result = freshResult();
  if (!options.db) {
    result.ok = false;
    result.errors.push("Firestore is not configured");
    return finish(result);
  }
  const db = options.db;
  const config = options.config ?? (await getEngineConfig(db));
  const budget = new Budget(options.timeBudgetMs ?? config.timeBudgetMs);
  const maxCandidates = options.maxCandidates ?? config.maxCandidatesPerRun;
  const today = lagosToday();

  let queue: CandidateDoc[];
  if (options.candidateIds?.length) {
    const loaded = await Promise.all(options.candidateIds.map((id) => getCandidate(db, id)));
    queue = loaded.filter((candidate): candidate is CandidateDoc => Boolean(candidate));
  } else {
    /* `verifying` and `scoring` are included deliberately. A function killed by its time
     * limit leaves a candidate in one of those states, and if the queue does not look
     * there it stays invisible for ever — which is how a directory ends up with dozens of
     * discoveries and nothing published. `new` is the status the pre-engine cron wrote. */
    queue = await listCandidates(db, QUEUEABLE_STATUSES, 200);
  }

  /* Live claims belong to another worker; stale ones are ours to finish. */
  queue = queue.filter((candidate) => !IN_FLIGHT_STATUSES.includes(candidate.status) || isStaleClaim(candidate));

  /* Candidates that hit the attempt ceiling are handled explicitly rather than skipped.
   * One that was never actually judged (no decision) was almost certainly starved by a
   * function timeout, not failed on its merits, so it gets its attempts back — at most
   * once an hour, so a genuinely crashing page cannot churn for ever. */
  for (const candidate of queue) {
    if (IN_FLIGHT_STATUSES.includes(candidate.status)) continue;
    if ((candidate.attempts ?? 0) < config.maxAttempts) continue;

    const lastTried = candidate.lastAttemptAt ? Date.parse(candidate.lastAttemptAt) : 0;
    const cooledDown = !lastTried || Date.now() - lastTried > 3_600_000;
    const everJudged = Boolean(candidate.decision);

    if (!everJudged && cooledDown) {
      await updateCandidate(db, candidate.id!, {
        status: "discovered",
        attempts: 0,
        nextAttemptAt: null,
        quarantineReason: null,
      });
      candidate.status = "discovered";
      candidate.attempts = 0;
      bump(result, "recovered");
    } else {
      await updateCandidate(db, candidate.id!, {
        status: "failed",
        nextAttemptAt: null,
        quarantineReason: `Gave up after ${candidate.attempts} attempts.`,
      });
      bump(result, "exhausted");
    }
  }
  queue = queue.filter(
    (candidate) => IN_FLIGHT_STATUSES.includes(candidate.status) || (candidate.attempts ?? 0) < config.maxAttempts,
  );

  /* Verification is I/O dominated — a fetch, a model call, a few link checks. Running three
   * at a time is the difference between a candidate every twenty seconds and a queue that
   * never clears, which is what "waiting" looks like to the founder. */
  const CONCURRENCY = 3;

  while (queue.length > 0 && (result.counters.processed ?? 0) < maxCandidates) {
    if (budget.leftMs < 25_000) {
      bump(result, "deferredForBudget", queue.length);
      break;
    }

    const batch = queue.splice(0, CONCURRENCY);

    const settled = await Promise.all(
      batch.map(async (candidate) => {
        const claimed = await claimCandidate(db, candidate.id!, config.maxAttempts);
        if (!claimed) return { claimed: null as CandidateDoc | null, outcome: null };
        bump(result, "processed");
        const outcome = await processCandidate({
          db,
          candidate: claimed,
          config,
          today,
          revalidate: options.revalidate,
        });
        return { claimed, outcome };
      }),
    );

    for (const { claimed, outcome } of settled) {
      if (!claimed) {
        bump(result, "skippedClaimed");
        continue;
      }
      if (!outcome) continue;

      if (outcome.outcome === "published") {
        bump(result, "published");
        result.published.push({
          code: outcome.code ?? "",
          title: claimed.extracted?.title.value ?? claimed.title,
          city: claimed.extracted?.city.value ?? "",
          url: claimed.url,
        });
      } else if (outcome.outcome === "rejected") {
        bump(result, "rejected");
        result.rejected.push({ url: claimed.url, reason: outcome.reason ?? "rejected" });
      } else if (outcome.outcome === "quarantined") {
        bump(result, "quarantined");
        result.quarantined.push({ url: claimed.url, reason: outcome.reason ?? "quarantined" });
      } else if (outcome.outcome === "duplicate") {
        bump(result, "duplicates");
      } else {
        bump(result, "failed");
      }
    }
  }

  if (queue.length > 0) bump(result, "deferredForBudget", queue.length);

  return finish(result);
}

export async function runRetries(options: RunOptions = {}): Promise<EngineRunResult> {
  const result = freshResult();
  if (!options.db) {
    result.ok = false;
    result.errors.push("Firestore is not configured");
    return finish(result);
  }
  const db = options.db;
  const config = options.config ?? (await getEngineConfig(db));
  const due = await listDueRetries(db, config, options.maxCandidates ?? 20);
  bump(result, "due", due.length);

  if (!due.length) return finish(result);

  const processed = await runProcessing({
    ...options,
    db,
    config,
    candidateIds: due.map((candidate) => candidate.id!),
  });

  /* Fold the nested run into this one so the log has a single entry. */
  for (const [key, value] of Object.entries(processed.counters)) bump(result, key, value);
  result.published.push(...processed.published);
  result.rejected.push(...processed.rejected);
  result.quarantined.push(...processed.quarantined);
  result.errors.push(...processed.errors);
  return finish(result);
}

/* ------------------------------------------------------------------ monitoring ---- */

/** Recompute one event's lifecycle and write it only when it changed. */
export async function refreshLifecycle(
  db: Db,
  config: EngineConfig,
  options: { limit?: number } = {},
): Promise<{ checked: number; changed: number }> {
  const today = lagosToday();
  const snap = await db
    .collection(COLLECTIONS.events)
    .where("status", "==", "published")
    .limit(options.limit ?? 500)
    .get();

  let changed = 0;
  const batch = db.batch();

  for (const doc of snap.docs) {
    const data = doc.data();
    const verdict = lifecycleFor(
      {
        start: data.start ?? null,
        end: data.end ?? null,
        deadline: data.deadline ?? null,
        applicationOpens: data.applicationOpens ?? null,
        cancelled: Boolean(data.cancelled),
      },
      today,
      config.closingSoonDays,
    );
    /* Once the event is over, it leaves the directory: not published, not linked, not in
     * the sitemap. The record itself stays so history and evidence survive. */
    if (verdict.status === "completed") {
      if (data.status !== "archived") {
        batch.set(
          doc.ref,
          {
            status: "archived",
            archivedAt: nowIso(),
            lifecycleStatus: "completed",
            lifecycleLabel: verdict.label,
            lifecycleCheckedAt: nowIso(),
          },
          { merge: true },
        );
        changed += 1;
      }
      continue;
    }

    if (data.lifecycleStatus !== verdict.status) {
      batch.set(
        doc.ref,
        { lifecycleStatus: verdict.status, lifecycleLabel: verdict.label, lifecycleCheckedAt: nowIso() },
        { merge: true },
      );
      changed += 1;
    }
  }

  if (changed) await batch.commit();
  return { checked: snap.size, changed };
}

export async function runClosingSoon(options: RunOptions = {}): Promise<EngineRunResult> {
  const result = freshResult();
  if (!options.db) {
    result.ok = false;
    result.errors.push("Firestore is not configured");
    return finish(result);
  }
  const db = options.db;
  const config = options.config ?? (await getEngineConfig(db));
  const { checked, changed } = await refreshLifecycle(db, config);
  bump(result, "checked", checked);
  bump(result, "changed", changed);
  return finish(result);
}

export async function runExpire(options: RunOptions = {}): Promise<EngineRunResult> {
  return runClosingSoon(options);
}

/**
 * Revisit published opportunities: has the deadline moved, the prize changed, the event
 * been cancelled, the application link died? Every change is versioned, never overwritten
 * silently, and nothing is deleted.
 */
export async function runMonitor(options: RunOptions = {}): Promise<EngineRunResult> {
  const result = freshResult();
  if (!options.db) {
    result.ok = false;
    result.errors.push("Firestore is not configured");
    return finish(result);
  }
  const db = options.db;
  const config = options.config ?? (await getEngineConfig(db));
  const budget = new Budget(options.timeBudgetMs ?? config.timeBudgetMs);
  const today = lagosToday();

  /* Revisit the ones that have gone longest without a check, so a run with a small budget
   * still rotates through the whole directory over a day. */
  const snap = await db
    .collection(COLLECTIONS.events)
    .where("status", "==", "published")
    .limit(200)
    .get();

  const ordered = [...snap.docs].sort((a, b) =>
    String(a.data().lastMonitoredAt ?? "").localeCompare(String(b.data().lastMonitoredAt ?? "")),
  );
  const slice = ordered.slice(0, options.maxCandidates ?? 6);
  bump(result, "eligible", ordered.length);

  for (const doc of slice) {
    if (budget.exhausted) break;
    const data = doc.data();
    const sourceUrl = data.sourceUrl ?? data.applyUrl;
    if (!sourceUrl) {
      bump(result, "skippedNoSource");
      continue;
    }

    bump(result, "monitored");
    const page = await fetchPage(sourceUrl, { timeoutMs: 12_000 });

    if (!page.ok) {
      if (page.status === 404 || page.status === 410) {
        await doc.ref.set(
          { applicationLinkBroken: true, applicationLinkCheckedAt: nowIso(), updatedAt: nowIso() },
          { merge: true },
        );
        await saveVersion(db, doc.id, { ...data, applicationLinkBroken: true }, "application_link_broken", page.error ?? "404");
        await log(db, {
          eventId: doc.id,
          stage: "monitor",
          status: "broken_link",
          message: `Application link is broken (${page.error}).`,
        });
        bump(result, "brokenLinks");
      }
      continue;
    }

    const extraction = await extractOpportunity({
      page,
      category: String(data.category ?? "nigeria-hackathons"),
    });
    if (!extraction.ok) {
      bump(result, "extractFailed");
      continue;
    }
    await recordUsage(db, [
      {
        provider: "gemini",
        requests: 1,
        promptTokens: extraction.usage.promptTokens,
        outputTokens: extraction.usage.outputTokens,
      },
    ]);

    const fresh = extraction.extracted;
    const changes = diffForMonitor(data, fresh, page);

    if (changes.length) {
      const verdict = lifecycleFor(
        {
          start: fresh.eventStart.value ?? data.start,
          end: fresh.eventEnd.value ?? data.end,
          deadline: fresh.applicationDeadline.value ?? data.deadline,
          applicationOpens: fresh.applicationOpens.value ?? data.applicationOpens ?? null,
          cancelled: changes.some((change) => change.kind === "event_cancelled") || Boolean(data.cancelled),
        },
        today,
        config.closingSoonDays,
      );

      await doc.ref.set(
        {
          deadline: fresh.applicationDeadline.value ?? data.deadline,
          start: fresh.eventStart.value ?? data.start,
          end: fresh.eventEnd.value ?? data.end,
          prize: fresh.prizeAmount.value ? data.prize : data.prize,
          eligibility: fresh.eligibility.value ?? data.eligibility,
          lifecycleStatus: verdict.status,
          lifecycleLabel: verdict.label,
          cancelled: verdict.status === "cancelled",
          lastMonitoredAt: nowIso(),
          deadlineChangedAt: changes.some((c) => c.field === "deadline") ? nowIso() : data.deadlineChangedAt ?? null,
          updatedAt: nowIso(),
        },
        { merge: true },
      );

      await saveVersion(db, doc.id, { ...data, _changes: changes }, "monitored_change", changes.map((c) => c.message).join(" "));
      await log(db, {
        eventId: doc.id,
        stage: "monitor",
        status: "changed",
        message: changes.map((change) => change.message).join(" "),
        detail: { changes },
      });
      bump(result, "changed");
    } else {
      await doc.ref.set({ lastMonitoredAt: nowIso() }, { merge: true });
    }

    /* Retract automatically when the organiser has cancelled the event. The listing stays
     * in the database with its history; it just stops being presented as open. */
    if (changes.some((change) => change.kind === "event_cancelled")) {
      const alreadyRetracted = Boolean(data.retracted);
      if (!alreadyRetracted) {
        await retractOpportunity(db, doc.id, "The source page states the event was cancelled.", "monitor");
        bump(result, "retracted");
      }
    }
  }

  return finish(result);
}

type MonitorChange = { kind: string; field: string; message: string };

/** Compare a published record with a fresh extraction of the same page. */
export function diffForMonitor(
  existing: Record<string, unknown>,
  fresh: ExtractedOpportunity,
  page: FetchedPage,
): MonitorChange[] {
  const changes: MonitorChange[] = [];
  const asString = (value: unknown) => (typeof value === "string" ? value : null);

  const newDeadline = fresh.applicationDeadline.value;
  const oldDeadline = asString(existing.deadline);
  if (newDeadline && oldDeadline && newDeadline !== oldDeadline) {
    changes.push({
      kind: newDeadline > oldDeadline ? "deadline_extended" : "deadline_shortened",
      field: "deadline",
      message: `Deadline moved from ${oldDeadline} to ${newDeadline}.`,
    });
  }

  const newStart = fresh.eventStart.value;
  const oldStart = asString(existing.start);
  if (newStart && oldStart && newStart !== oldStart) {
    changes.push({ kind: "dates_changed", field: "start", message: `Start date moved from ${oldStart} to ${newStart}.` });
  }

  const newEligibility = fresh.eligibility.value;
  const oldEligibility = asString(existing.eligibility);
  if (
    newEligibility &&
    oldEligibility &&
    newEligibility.length > 20 &&
    !newEligibility.toLowerCase().includes(oldEligibility.toLowerCase().slice(0, 24))
  ) {
    changes.push({ kind: "eligibility_changed", field: "eligibility", message: "Eligibility requirements changed." });
  }

  const cancellation = /\b(event|competition|hackathon)\b[^.]{0,40}\b(cancelled|canceled|postponed indefinitely|will not hold)\b/i.test(
    page.text,
  );
  if (cancellation) {
    changes.push({ kind: "event_cancelled", field: "cancelled", message: "The page states the event was cancelled." });
  }

  return changes;
}

/* --------------------------------------------------------------------- finish ---- */

function finish(result: EngineRunResult): EngineRunResult {
  result.finishedAt = nowIso();
  result.durationMs = Date.parse(result.finishedAt) - Date.parse(result.startedAt);
  result.ok = result.errors.length === 0;
  return result;
}

/** Wrap a job in its lock and its run log. Every scheduled endpoint goes through here. */
export async function withJob(kind: JobKind, options: RunOptions, work: (options: RunOptions) => Promise<EngineRunResult>): Promise<EngineRunResult> {
  const result = freshResult();
  const db = options.db;
  if (!db) {
    result.ok = false;
    result.errors.push("Firestore is not configured");
    return finish(result);
  }

  const token = await acquireJobLock(db, kind);
  if (!token) {
    result.ok = true;
    bump(result, "skipped");
    result.errors.push(`job ${kind} is already running`);
    return finish(result);
  }

  try {
    const run = await work({ ...options, db });
    await recordJobRun(db, {
      kind,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      ok: run.ok,
      counters: run.counters,
      errors: run.errors,
      budgetUsed: run.durationMs,
    });
    return run;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    result.ok = false;
    result.errors.push(message);
    const failed = finish(result);
    await recordJobRun(db, {
      kind,
      startedAt: failed.startedAt,
      finishedAt: failed.finishedAt,
      ok: false,
      counters: failed.counters,
      errors: failed.errors,
      budgetUsed: failed.durationMs,
    });
    return failed;
  } finally {
    await releaseJobLock(db, kind, token, "ok");
  }
}

/** The one-shot pipeline the existing admin button and cron already call. */
export async function runEngine(options: RunOptions = {}): Promise<EngineRunResult> {
  return withJob("discover", options, async (scoped) => {
    const total = options.timeBudgetMs ?? 45_000;

    /* Processing first. Publishing is the point of the engine, and discovery is the part
     * that can eat an entire budget on its own (six provider calls plus sixty writes).
     * Running discovery first is how the directory stayed empty while candidates piled up. */
    const processing = await runProcessing({ ...scoped, timeBudgetMs: Math.round(total * 0.75) });

    const remaining = total - processing.durationMs;
    if (remaining < 15_000) {
      bump(processing, "discoverySkippedForBudget");
      return processing;
    }

    const discovery = await runDiscovery({ ...scoped, timeBudgetMs: remaining });
    for (const [key, value] of Object.entries(discovery.counters)) bump(processing, key, value);
    processing.errors.push(...discovery.errors);
    return processing;
  });
}

export type { JobRun };
export { completeness, eventFingerprint };
