/* What the founder's dashboard reads, and what the manual overrides do.
 *
 * Manual review is the exception path: the engine publishes on its own, and these actions
 * exist for the cases it deliberately refuses to guess about. Every override is attributed
 * and leaves a version behind, so "who published this" always has an answer. */

import type { Db } from "./store";
import {
  COLLECTIONS,
  getCandidate,
  listCandidates,
  log,
  nowIso,
  saveEngineConfig,
  updateCandidate,
  type VerificationRow,
} from "./store";
import { publishOpportunity } from "./publish";
import type {
  CandidateDoc,
  CandidateStatus,
  DecisionRecord,
  EngineConfig,
  ScoreBreakdown,
  VerificationModule,
} from "./types";

export type SourceStat = {
  domain: string;
  total: number;
  published: number;
  rejected: number;
  quarantined: number;
  duplicates: number;
  lastSeen: string;
  sampleUrl: string;
};

/** Group candidates by domain: which sites are actually producing opportunities? */
export async function listSourceStats(db: Db, limit = 60): Promise<SourceStat[]> {
  const candidates = await listCandidates(
    db,
    ["discovered", "extracting", "verifying", "scoring", "quarantined", "rejected", "published", "duplicate", "failed"],
    1_000,
  );

  const byDomain = new Map<string, SourceStat>();
  for (const candidate of candidates) {
    const domain = candidate.domain || "unknown";
    const entry =
      byDomain.get(domain) ??
      ({ domain, total: 0, published: 0, rejected: 0, quarantined: 0, duplicates: 0, lastSeen: "", sampleUrl: candidate.url } as SourceStat);
    entry.total += 1;
    if (candidate.status === "published") entry.published += 1;
    if (candidate.status === "rejected") entry.rejected += 1;
    if (candidate.status === "quarantined") entry.quarantined += 1;
    if (candidate.status === "duplicate") entry.duplicates += 1;
    const seen = candidate.updatedAt ?? candidate.createdAt ?? "";
    if (seen > entry.lastSeen) entry.lastSeen = seen;
    byDomain.set(domain, entry);
  }

  return [...byDomain.values()].sort((a, b) => b.total - a.total).slice(0, limit);
}

export type RecentVerification = VerificationRow & {
  decision?: { decision?: string; score?: number; reasons?: string[] };
};

export async function listRecentVerifications(db: Db, limit = 40): Promise<RecentVerification[]> {
  const snap = await db.collection(COLLECTIONS.verificationResults).limit(limit).get();
  return snap.docs
    .map((doc) => Object.assign({ id: doc.id }, doc.data()) as RecentVerification)
    .sort((a, b) => String(b.ranAt ?? "").localeCompare(String(a.ranAt ?? "")));
}

export type CandidateDetail = {
  candidate: CandidateDoc;
  verification: VerificationRow | null;
  logs: Array<Record<string, unknown> & { id: string }>;
  event: Record<string, unknown> | null;
};

export async function getCandidateDetail(db: Db, id: string): Promise<CandidateDetail | null> {
  const candidate = await getCandidate(db, id);
  if (!candidate) return null;

  const [verifications, logsSnap, event] = await Promise.all([
    db.collection(COLLECTIONS.verificationResults).where("candidateId", "==", id).limit(3).get(),
    db.collection(COLLECTIONS.logs).where("candidateId", "==", id).limit(50).get(),
    candidate.publishedEventId
      ? db.collection(COLLECTIONS.events).doc(candidate.publishedEventId).get()
      : Promise.resolve(null),
  ]);

  const rows = verifications.docs
    .map((doc) => Object.assign({ id: doc.id }, doc.data()) as VerificationRow)
    .sort((a, b) => String(b.ranAt ?? "").localeCompare(String(a.ranAt ?? "")));

  return {
    candidate,
    verification: rows[0] ?? null,
    logs: logsSnap.docs
      .map((doc) => Object.assign({ id: doc.id }, doc.data()) as Record<string, unknown> & { id: string })
      .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? ""))),
    event: event && event.exists ? ({ __id: event.id, ...(event.data() ?? {}) } as Record<string, unknown>) : null,
  };
}

/* ------------------------------------------------------------------ overrides ---- */

export type OverrideResult = { ok: boolean; message: string; code?: string };

/**
 * Publish a quarantined candidate by hand. The founder is overriding a threshold, not the
 * checks: the saved verification evidence is reused, and the decision records who acted.
 */
export async function publishCandidateAsAdmin(
  db: Db,
  id: string,
  actor: string,
  config: EngineConfig,
): Promise<OverrideResult> {
  const candidate = await getCandidate(db, id);
  if (!candidate) return { ok: false, message: "Candidate not found." };
  if (candidate.status === "published" && candidate.publishedCode) {
    return { ok: true, message: `Already published as ${candidate.publishedCode}.`, code: candidate.publishedCode };
  }
  if (!candidate.extracted) {
    return { ok: false, message: "There is no extracted record yet. Recheck the candidate first." };
  }

  const verificationSnap = await db
    .collection(COLLECTIONS.verificationResults)
    .where("candidateId", "==", id)
    .limit(3)
    .get();
  const verification = verificationSnap.docs
    .map((doc) => doc.data() as { modules?: VerificationModule[]; breakdown?: ScoreBreakdown; decision?: DecisionRecord })
    .sort((a, b) => String(b.decision?.decidedAt ?? "").localeCompare(String(a.decision?.decidedAt ?? "")))[0];

  if (!verification?.modules || !verification.breakdown) {
    return { ok: false, message: "There is no verification evidence yet. Recheck the candidate first." };
  }

  const decision: DecisionRecord = {
    decision: "publish",
    score: verification.breakdown.total,
    threshold: config.publishThreshold,
    reasons: [`Published manually by ${actor}.`],
    blocking: [],
    decidedAt: nowIso(),
  };

  const published = await publishOpportunity({
    db,
    candidate,
    extracted: candidate.extracted,
    modules: verification.modules,
    breakdown: verification.breakdown,
    decision,
    config,
    today: new Date().toISOString().slice(0, 10),
    revalidate: true,
  });

  if (!published.ok) return { ok: false, message: `Publishing failed: ${published.error}` };

  await updateCandidate(db, id, {
    status: "published",
    decision,
    quarantineReason: null,
    rejectionReason: null,
  });

  await log(db, {
    candidateId: id,
    eventId: published.eventId,
    stage: "override",
    status: "published",
    message: `Published manually by ${actor}.`,
  });

  return { ok: true, message: `Published as ${published.code}.`, code: published.code };
}

export async function rejectCandidateAsAdmin(db: Db, id: string, actor: string, reason: string): Promise<OverrideResult> {
  const candidate = await getCandidate(db, id);
  if (!candidate) return { ok: false, message: "Candidate not found." };

  await updateCandidate(db, id, {
    status: "rejected",
    rejectionReason: reason || `Rejected manually by ${actor}.`,
    nextAttemptAt: null,
  });
  await log(db, {
    candidateId: id,
    stage: "override",
    status: "rejected",
    message: reason || `Rejected manually by ${actor}.`,
  });
  return { ok: true, message: "Candidate rejected." };
}

/** Put a candidate back in the queue and let it be processed again immediately. */
export async function restoreCandidateAsAdmin(db: Db, id: string, actor: string): Promise<OverrideResult> {
  const candidate = await getCandidate(db, id);
  if (!candidate) return { ok: false, message: "Candidate not found." };

  await updateCandidate(db, id, {
    status: "discovered",
    rejectionReason: null,
    quarantineReason: null,
    nextAttemptAt: null,
    attempts: 0,
  });
  await log(db, {
    candidateId: id,
    stage: "override",
    status: "restored",
    message: `Restored to the queue by ${actor}.`,
  });
  return { ok: true, message: "Candidate restored. It will be picked up on the next extraction run." };
}

export async function markDuplicateAsAdmin(
  db: Db,
  id: string,
  eventId: string,
  actor: string,
): Promise<OverrideResult> {
  const candidate = await getCandidate(db, id);
  if (!candidate) return { ok: false, message: "Candidate not found." };

  await updateCandidate(db, id, {
    status: "duplicate",
    duplicateOfEventId: eventId || null,
    nextAttemptAt: null,
  });
  await log(db, {
    candidateId: id,
    stage: "override",
    status: "duplicate",
    message: `${actor} marked this as a duplicate of ${eventId || "an existing listing"}.`,
  });
  return { ok: true, message: "Marked as duplicate." };
}

/** Stop reading from a domain. Existing opportunities are untouched. */
export async function excludeSource(db: Db, domain: string, config: EngineConfig): Promise<OverrideResult> {
  const clean = domain.trim().toLowerCase();
  if (!clean) return { ok: false, message: "No domain given." };

  const excluded = new Set(config.excludedDomains ?? []);
  excluded.add(clean);
  await saveEngineConfig(db, { excludedDomains: [...excluded] });
  await log(db, { stage: "override", status: "source_excluded", message: `Excluded ${clean} from discovery.` });
  return { ok: true, message: `${clean} will not be read again.` };
}

export type CandidateBucket = {
  statuses: CandidateStatus[];
  label: string;
  description: string;
};

export const BUCKETS: Record<string, CandidateBucket> = {
  published: {
    statuses: ["published"],
    label: "Published",
    description: "Listed on the public site because they passed every mandatory check.",
  },
  attention: {
    statuses: ["quarantined", "failed"],
    label: "Needs attention",
    description: "Held back rather than accused: uncertain evidence, a failed fetch or a low score.",
  },
  rejected: {
    statuses: ["rejected"],
    label: "Rejected",
    description: "Refused because the evidence established a concrete failure.",
  },
  duplicates: {
    statuses: ["duplicate"],
    label: "Duplicates",
    description: "Merged onto an existing listing instead of published twice.",
  },
};
