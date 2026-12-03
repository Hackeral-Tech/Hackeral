/* The engine's vocabulary.
 *
 * Hackeral stores its data in Firestore, so the "tables" named in the product brief map
 * onto collections like this:
 *
 *   opportunities          -> `events`            (the published directory; already live)
 *   organisers             -> `organisers`
 *   categories             -> `engineCategories`
 *   opportunity_tracks     -> `tracks` array on the event + `trackIndex`
 *   discovery_candidates   -> `discoveryCandidates`
 *   discovery_sources      -> `discoverySources`
 *   opportunity_sources    -> `events/{id}/sources`
 *   opportunity_assets     -> `events/{id}/assets`
 *   verification_results   -> `verificationResults`
 *   verification_logs      -> `verificationLogs`
 *   discovery_jobs         -> `discoveryJobs` (+ `attempts` array, `jobAttempts`)
 *   opportunity_versions   -> `events/{id}/versions`
 *   profiles               -> `profiles`          (already live)
 *   saved_opportunities    -> `savedEvents`       (already live)
 *
 * Keeping `events` as the published table is deliberate: the public directory, the sitemap,
 * the city and organiser pages and the saved-events dashboard already read it. The engine
 * writes the same shape it has always written, and adds fields on the side.
 */

/** What a page is. Distinct from "is it good" — relevance decides that. */
export type OpportunityType =
  | "hackathon"
  | "innovation_challenge"
  | "startup_competition"
  | "pitch_competition"
  | "engineering_challenge"
  | "robotics_challenge"
  | "research_competition"
  | "design_competition"
  | "agriculture_challenge"
  | "web3_hackathon"
  | "ai_competition"
  | "social_impact"
  | "other";

export type EventFormat = "in_person" | "remote" | "hybrid";

export type Confidence = "high" | "medium" | "low";

/** Whether the model read the fact or reasoned to it. Inferred values never satisfy a
 *  critical check on their own. */
export type EvidenceKind = "explicit" | "inferred";

/** One extracted field, carried with the evidence that supports it. */
export type EvidenceField = {
  value: string | null;
  /** Where the value was read. A fragment identifier or the page URL itself. */
  evidenceUrl: string | null;
  /** The supporting sentence, quoted from the page. Never the model's own prose. */
  evidenceText: string | null;
  confidence: Confidence;
  kind: EvidenceKind;
};

export type ExtractedOpportunity = {
  title: EvidenceField;
  description: EvidenceField;
  opportunityType: EvidenceField;
  category: EvidenceField;
  subcategory: EvidenceField;
  tracks: EvidenceField;
  organiser: EvidenceField;
  organiserWebsite: EvidenceField;
  prizeAmount: EvidenceField;
  prizeCurrency: EvidenceField;
  prizeDistribution: EvidenceField;
  applicationFee: EvidenceField;
  eligibility: EvidenceField;
  teamSize: EvidenceField;
  applicationOpens: EvidenceField;
  applicationDeadline: EvidenceField;
  eventStart: EvidenceField;
  eventEnd: EvidenceField;
  eventFormat: EvidenceField;
  venue: EvidenceField;
  city: EvidenceField;
  state: EvidenceField;
  country: EvidenceField;
  applicationUrl: EvidenceField;
  officialUrl: EvidenceField;
  sourceUrl: EvidenceField;
  flyerUrl: EvidenceField;
  logoUrl: EvidenceField;
};

export const EXTRACTED_FIELDS: Array<keyof ExtractedOpportunity> = [
  "title",
  "description",
  "opportunityType",
  "category",
  "subcategory",
  "tracks",
  "organiser",
  "organiserWebsite",
  "prizeAmount",
  "prizeCurrency",
  "prizeDistribution",
  "applicationFee",
  "eligibility",
  "teamSize",
  "applicationOpens",
  "applicationDeadline",
  "eventStart",
  "eventEnd",
  "eventFormat",
  "venue",
  "city",
  "state",
  "country",
  "applicationUrl",
  "officialUrl",
  "sourceUrl",
  "flyerUrl",
  "logoUrl",
];

/** Candidate pipeline states. Publication status is a different axis entirely. */
export type CandidateStatus =
  /** Written by the pre-engine discovery cron. Still processable; never re-created. */
  | "new"
  | "discovered"
  | "extracting"
  | "verifying"
  | "scoring"
  | "quarantined"
  | "rejected"
  | "published"
  | "duplicate"
  | "failed";

/** Everything a worker may pick up, including the legacy `new`. */
export const QUEUEABLE_STATUSES: CandidateStatus[] = [
  "new",
  "discovered",
  "extracting",
  "verifying",
  "scoring",
];

export const PUBLISHED_STATES: CandidateStatus[] = ["published", "duplicate"];

/** Application lifecycle. Never conflated with the candidate pipeline above. */
export type LifecycleStatus =
  | "upcoming"
  | "open"
  | "closing_soon"
  | "closed"
  | "ongoing"
  | "completed"
  | "cancelled";

export type CheckStatus = "pass" | "warn" | "fail" | "skipped";

export type VerificationModuleId =
  | "authenticity"
  | "relevance"
  | "application"
  | "deadline"
  | "location"
  | "prize"
  | "image"
  | "duplicate";

export type ScoreCriterion =
  | "sourceCredibility"
  | "application"
  | "relevance"
  | "completeness"
  | "deadline"
  | "consistency"
  | "image";

/** A single machine-checkable observation. `code` is stable so the UI and tests can
 *  assert on it without matching prose. */
export type Finding = {
  code: string;
  status: CheckStatus;
  message: string;
  url?: string | null;
  evidence?: string | null;
};

export type VerificationModule = {
  id: VerificationModuleId;
  status: CheckStatus;
  /** 0..1. The module owns this; the scorer only weights it. */
  score: number;
  findings: Finding[];
  /** True when a `fail` here must block publishing regardless of the total score. */
  critical: boolean;
  /** Module-specific detail kept for the evidence report. */
  data?: Record<string, unknown>;
};

export type ScoreBreakdown = {
  total: number;
  criteria: Array<{
    id: ScoreCriterion;
    weight: number;
    /** 0..1 */
    ratio: number;
    points: number;
    note: string;
  }>;
};

export type Decision = "publish" | "quarantine" | "reject" | "duplicate";

export type DecisionRecord = {
  decision: Decision;
  score: number;
  threshold: number;
  reasons: string[];
  /** Findings that forced the outcome, independent of the score. */
  blocking: string[];
  decidedAt: string;
};

/** A page the engine actually retrieved. */
export type SourceRecord = {
  url: string;
  originalUrl: string;
  domain: string;
  title: string;
  publishedAt: string | null;
  retrievedAt: string;
  provider: string;
  queries: string[];
  httpStatus: number | null;
  contentType: string | null;
  /** sha256 of the visible text, used to notice that a page changed. */
  textFingerprint: string;
  imageUrl: string | null;
  links: string[];
  /** The extracted text, capped. Stored so a later monitor pass can diff it. */
  textExcerpt?: string | null;
};

export type CandidateDoc = {
  id?: string;
  /** Canonical URL. The identity of a candidate. */
  url: string;
  originalUrl: string;
  domain: string;
  title: string;
  snippet: string;
  provider: string;
  query: string;
  queries: string[];
  category: string;
  status: CandidateStatus;
  /** sha256 of canonical URL + normalised title, for cheap duplicate detection. */
  fingerprint: string;
  /** sha256 of the retrieved page text, when we have fetched it. */
  contentFingerprint: string | null;
  discoveryScore: number;
  attempts: number;
  lastAttemptAt: string | null;
  nextAttemptAt: string | null;
  rejectionReason: string | null;
  quarantineReason: string | null;
  publishedEventId: string | null;
  publishedCode: string | null;
  duplicateOfEventId: string | null;
  extracted: ExtractedOpportunity | null;
  sources: SourceRecord[];
  score: number | null;
  scoreBreakdown: ScoreBreakdown | null;
  decision: DecisionRecord | null;
  verificationIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type ModuleRunBundle = {
  candidateId: string;
  url: string;
  modules: VerificationModule[];
  ranAt: string;
};

/** Result of one judged candidate, in or out of the directory. */
export type VerifiedOpportunity = {
  candidate: CandidateDoc;
  modules: VerificationModule[];
  breakdown: ScoreBreakdown;
  decision: DecisionRecord;
};

export type JobKind =
  | "discover"
  | "extract"
  | "verify"
  | "retry"
  | "monitor"
  | "closing_soon"
  | "expire";

export type JobRun = {
  kind: JobKind;
  startedAt: string;
  finishedAt: string;
  ok: boolean;
  /** Counters the dashboard renders: discovered, extracted, published, ... */
  counters: Record<string, number>;
  errors: string[];
  budgetUsed: number;
};

export type EngineConfig = {
  /** At or above this (and no blocking failure) the engine publishes. */
  publishThreshold: number;
  /** At or above this it is quarantined for corroboration; below it is rejected when the
   *  evidence establishes a real failure. */
  reviewThreshold: number;
  weights: Record<ScoreCriterion, number>;
  autoPublish: boolean;
  maxQueriesPerRun: number;
  maxCandidatesPerRun: number;
  timeBudgetMs: number;
  maxAttempts: number;
  retryBackoffMinutes: number[];
  /** A candidate not looked at for this long is retried. */
  retryAfterHours: number;
  closingSoonDays: number;
  monitorAfterHours: number;
  categories: string[];
  /** Domains the engine must never publish from. */
  excludedDomains: string[];
  /** Domains that count as a corroborating official source. */
  trustedDomains: string[];
};
