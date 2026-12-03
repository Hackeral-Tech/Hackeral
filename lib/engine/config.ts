/* Engine configuration: the dials the founder can turn without a deploy.
 *
 * Defaults live here as plain data so they can be unit tested; Firestore overrides are
 * merged on top by `store.getEngineConfig`. Weights must always total 100. */

import type { EngineConfig, ScoreCriterion } from "./types";

export const SCORE_CRITERIA: ScoreCriterion[] = [
  "sourceCredibility",
  "application",
  "relevance",
  "completeness",
  "deadline",
  "consistency",
  "image",
];

export const CRITERION_LABELS: Record<ScoreCriterion, string> = {
  sourceCredibility: "Source credibility",
  application: "Application verification",
  relevance: "Opportunity relevance",
  completeness: "Information completeness",
  deadline: "Deadline and status",
  consistency: "Evidence consistency",
  image: "Image and metadata",
};

/** The brief's opening weights. Kept in this order so the dashboard reads the same way. */
export const DEFAULT_WEIGHTS: Record<ScoreCriterion, number> = {
  sourceCredibility: 25,
  application: 20,
  relevance: 15,
  completeness: 15,
  deadline: 10,
  consistency: 10,
  image: 5,
};

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  /* Publishing needs a strong record, not a perfect one: 80 means every mandatory check
   * passed and the evidence is sound. The 65–79 band is held for review; below 65 the
   * engine rejects only when the evidence establishes a failure. All three are adjustable
   * in the dashboard, and a critical failure still blocks publishing at any score. */
  publishThreshold: 80,
  reviewThreshold: 65,
  weights: { ...DEFAULT_WEIGHTS },
  /** The kill switch. Setting this false turns the engine into a queue that never
   *  publishes on its own. */
  autoPublish: true,
  maxQueriesPerRun: 6,
  maxCandidatesPerRun: 8,
  timeBudgetMs: 45_000,
  maxAttempts: 3,
  retryBackoffMinutes: [30, 180, 720],
  retryAfterHours: 6,
  closingSoonDays: 14,
  monitorAfterHours: 24,
  categories: [
    "nigeria-hackathons",
    "ai-competitions",
    "robotics-challenges",
    "engineering-innovation",
    "startup-pitch",
    "university-innovation",
    "research-competitions",
    "web3-hackathons",
    "agricultural-innovation",
    "design-competitions",
    "social-impact",
    "africa-open",
    "remote-open",
  ],
  excludedDomains: [],
  trustedDomains: [
    "lu.ma", "luma.com", "eventbrite.com", "devpost.com", "devfolio.co", "mlh.io",
    "unstop.com", "gdg.community.dev", "developers.google.com", "techcabal.com",
    "techpoint.africa", "cchubnigeria.com", "nitda.gov.ng", "ncc.gov.ng",
    "undp.org", "unicef.org", "worldbank.org", "mastercardfdn.org", "google.org",
  ],
};

export const THRESHOLD_LIMITS = { min: 0, max: 100 };

/** Merge a partial Firestore document over the defaults, rejecting nonsense. */
export function mergeEngineConfig(overrides: Partial<EngineConfig> | null | undefined): EngineConfig {
  const merged: EngineConfig = { ...DEFAULT_ENGINE_CONFIG };
  if (!overrides) return merged;

  const numbers: Array<keyof EngineConfig> = [
    "publishThreshold", "reviewThreshold", "maxQueriesPerRun", "maxCandidatesPerRun",
    "timeBudgetMs", "maxAttempts", "retryAfterHours", "closingSoonDays", "monitorAfterHours",
  ];
  for (const key of numbers) {
    const value = overrides[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      (merged[key] as number) = Math.round(value);
    }
  }

  if (typeof overrides.autoPublish === "boolean") merged.autoPublish = overrides.autoPublish;

  if (Array.isArray(overrides.categories) && overrides.categories.length) {
    merged.categories = overrides.categories.filter((c): c is string => typeof c === "string");
  }
  if (Array.isArray(overrides.excludedDomains)) {
    merged.excludedDomains = overrides.excludedDomains
      .filter((d): d is string => typeof d === "string")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
  }
  if (Array.isArray(overrides.trustedDomains) && overrides.trustedDomains.length) {
    merged.trustedDomains = overrides.trustedDomains
      .filter((d): d is string => typeof d === "string")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
  }
  if (Array.isArray(overrides.retryBackoffMinutes) && overrides.retryBackoffMinutes.length) {
    merged.retryBackoffMinutes = overrides.retryBackoffMinutes
      .filter((n): n is number => typeof n === "number" && n >= 0)
      .map((n) => Math.round(n));
  }

  if (overrides.weights && typeof overrides.weights === "object") {
    const candidate = { ...DEFAULT_WEIGHTS };
    for (const criterion of SCORE_CRITERIA) {
      const value = (overrides.weights as Record<string, unknown>)[criterion];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) candidate[criterion] = value;
    }
    merged.weights = candidate;
  }

  // Review can never sit above publish, or a candidate could be "quarantined" and
  // "published" at once.
  merged.publishThreshold = clamp(merged.publishThreshold, 1, 100);
  merged.reviewThreshold = clamp(merged.reviewThreshold, 0, merged.publishThreshold);
  merged.maxQueriesPerRun = clamp(merged.maxQueriesPerRun, 1, 24);
  merged.maxCandidatesPerRun = clamp(merged.maxCandidatesPerRun, 1, 40);
  merged.timeBudgetMs = clamp(merged.timeBudgetMs, 5_000, 300_000);
  merged.maxAttempts = clamp(merged.maxAttempts, 1, 10);

  return merged;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type WeightProblem = { ok: false; total: number; message: string } | { ok: true; total: number };

/** Weights are a percentage budget; anything else makes the 100-point score a lie. */
export function validateWeights(weights: Record<ScoreCriterion, number>): WeightProblem {
  const total = SCORE_CRITERIA.reduce((sum, key) => sum + (Number(weights[key]) || 0), 0);
  if (Math.abs(total - 100) > 0.001) {
    return { ok: false, total, message: `Weights add up to ${round1(total)}; they must total 100.` };
  }
  for (const key of SCORE_CRITERIA) {
    if ((Number(weights[key]) || 0) < 0) {
      return { ok: false, total, message: `${CRITERION_LABELS[key]} cannot be negative.` };
    }
  }
  return { ok: true, total };
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
