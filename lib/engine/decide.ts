/* The decision.
 *
 * Score is one input among several. The rules below are the ones the brief calls
 * non-negotiable, expressed once, in one place, so they can be read and tested:
 *
 *   - a critical verification failure blocks publishing at any score;
 *   - a duplicate is never published;
 *   - an expired call is never published as open;
 *   - uncertainty is quarantined, not labelled fraudulent;
 *   - below the review threshold we only reject when the evidence establishes a failure. */

import type { DecisionRecord, EngineConfig, VerificationModule } from "./types";

/** Critical failures that mean "we could not establish this", not "this is bad". These
 *  quarantine: a dead link today may be a deploy in progress, a page that 503s is not
 *  evidence of fraud, and a page that never names its organiser is a gap in our extraction
 *  as often as it is a red flag. */
export const UNCERTAIN_CODES = new Set([
  "authenticity.source_unavailable",
  "authenticity.source_error",
  "authenticity.source_thin",
  "authenticity.organiser_missing",
  "location.no_place",
  "application.unreachable",
  "application.blocked",
  "application.server_error",
  "application.redirect_offdomain",
  "deadline.unreadable",
  "deadline.missing",
]);

/** Findings that are decisive on their own: the page itself establishes the problem. */
export const DECISIVE_CODES = new Set([
  "duplicate.certain",
  "duplicate.likely",
  "deadline.expired",
  "deadline.opens_after_close",
  "relevance.no_competition",
  "relevance.no_reward",
  "relevance.conference_only",
  "relevance.excluded_kind",
  "location.not_nigerian",
  "location.not_physical",
  "authenticity.evidence_ungrounded",
  "application.dead_link",
  "application.no_url",
  "application.unsafe_url",
]);

export type DecisionInput = {
  score: number;
  modules: VerificationModule[];
  config: EngineConfig;
};

export function decide(input: DecisionInput): DecisionRecord {
  const { score, modules, config } = input;
  const decidedAt = new Date().toISOString();

  const blocking: string[] = [];
  const uncertain: string[] = [];

  for (const module of modules) {
    for (const item of module.findings) {
      if (item.status !== "fail") continue;
      if (!module.critical) continue;
      if (UNCERTAIN_CODES.has(item.code)) uncertain.push(item.code);
      else blocking.push(item.code);
    }
  }

  const reasons: string[] = [];
  const duplicate = modules
    .find((module) => module.id === "duplicate")
    ?.findings.find((item) => item.code.startsWith("duplicate.") && item.status === "fail");

  /* 1. A duplicate is never published, whatever it scored. */
  if (duplicate) {
    return {
      decision: "duplicate",
      score,
      threshold: config.publishThreshold,
      reasons: [duplicate.message],
      blocking: [...new Set([duplicate.code])],
      decidedAt,
    };
  }

  /* 2. A decisive failure beats a high score. */
  const decisive = blocking.filter((code) => DECISIVE_CODES.has(code));
  if (decisive.length) {
    for (const module of modules) {
      for (const item of module.findings) {
        if (decisive.includes(item.code)) reasons.push(item.message);
      }
    }
    return {
      decision: "reject",
      score,
      threshold: config.publishThreshold,
      reasons: [...new Set(reasons)].slice(0, 6),
      blocking: [...new Set(blocking)],
      decidedAt,
    };
  }

  /* 3. A critical failure that is not decisive, or any uncertainty, quarantines. */
  if (blocking.length || uncertain.length) {
    for (const module of modules) {
      for (const item of module.findings) {
        if (blocking.includes(item.code) || uncertain.includes(item.code)) reasons.push(item.message);
      }
    }
    return {
      decision: "quarantine",
      score,
      threshold: config.publishThreshold,
      reasons: [...new Set(reasons)].slice(0, 6),
      blocking: [...new Set([...blocking, ...uncertain])],
      decidedAt,
    };
  }

  /* 4. The kill switch. */
  if (!config.autoPublish) {
    return {
      decision: "quarantine",
      score,
      threshold: config.publishThreshold,
      reasons: ["Automatic publishing is switched off in the engine configuration."],
      blocking: ["config.auto_publish_off"],
      decidedAt,
    };
  }

  /* 5. Thresholds. */
  if (score >= config.publishThreshold) {
    return {
      decision: "publish",
      score,
      threshold: config.publishThreshold,
      reasons: [`Score ${score} meets the publish threshold of ${config.publishThreshold} with no blocking failure.`],
      blocking: [],
      decidedAt,
    };
  }

  if (score >= config.reviewThreshold) {
    return {
      decision: "quarantine",
      score,
      threshold: config.publishThreshold,
      reasons: [
        `Score ${score} is below the publish threshold of ${config.publishThreshold}; the candidate is held for corroboration.`,
      ],
      blocking: ["score.below_publish_threshold"],
      decidedAt,
    };
  }

  /* 6. Below the review threshold: only reject when something concrete failed. Any
   *    remaining warning-level defect means we do not know enough to call it fraudulent. */
  const warnings = modules
    .flatMap((module) => module.findings)
    .filter((item) => item.status === "warn")
    .map((item) => item.code);

  if (warnings.length === 0) {
    return {
      decision: "reject",
      score,
      threshold: config.publishThreshold,
      reasons: [`Score ${score} is below the review threshold of ${config.reviewThreshold} and nothing verifiable was found.`],
      blocking: ["score.below_review_threshold"],
      decidedAt,
    };
  }

  return {
    decision: "quarantine",
    score,
    threshold: config.publishThreshold,
    reasons: [
      `Score ${score} is below the review threshold of ${config.reviewThreshold}, but the defects are unverified; quarantined rather than rejected.`,
    ],
    blocking: ["score.below_review_threshold", ...warnings.slice(0, 5)],
    decidedAt,
  };
}

export const DECISION_COPY = {
  publish: "Published automatically",
  quarantine: "Quarantined for corroboration",
  reject: "Rejected",
  duplicate: "Merged as a duplicate",
} as const;
