/* Deterministic scoring.
 *
 * The model never decides the score. It reads pages and reports evidence; this file turns
 * the eight verification results into a number between 0 and 100 using fixed weights and
 * fixed arithmetic. Same inputs always produce the same score, which is what makes the
 * threshold in the brief meaningful — and testable. */

import { completeness } from "./extract";
import { SCORE_CRITERIA, CRITERION_LABELS, round1 } from "./config";
import type { EngineConfig, ExtractedOpportunity, ScoreBreakdown, VerificationModule } from "./types";

/** Findings that describe a contradiction between two claims. Each one dents consistency. */
const CONTRADICTION_CODES = new Set([
  "location.city_venue_conflict",
  "location.country_conflict",
  "deadline.after_event",
  "deadline.page_says_closed",
  "deadline.extended",
  "prize.amount_unverified",
  "image.dates_conflict",
  "image.prize_conflict",
  "authenticity.evidence_partly_grounded",
]);

export function moduleById(modules: VerificationModule[], id: VerificationModule["id"]): VerificationModule | undefined {
  return modules.find((module) => module.id === id);
}

/**
 * Consistency is the one criterion with no module of its own: it is what is left over when
 * two checks disagree. It blends evidence grounding with the absence of contradictions.
 */
export function consistencyRatio(modules: VerificationModule[]): { ratio: number; contradictions: number } {
  const authenticity = moduleById(modules, "authenticity");
  const groundingRatio = Number(
    (authenticity?.data as { grounding?: { ratio?: number } } | undefined)?.grounding?.ratio ?? 0.6,
  );

  const contradictions = modules
    .flatMap((module) => module.findings)
    .filter((item) => CONTRADICTION_CODES.has(item.code)).length;

  const contradictionScore = Math.max(0, 1 - contradictions * 0.22);
  return {
    ratio: Math.max(0, Math.min(1, groundingRatio * 0.5 + contradictionScore * 0.5)),
    contradictions,
  };
}

export function scoreOpportunity(input: {
  extracted: ExtractedOpportunity;
  modules: VerificationModule[];
  config: EngineConfig;
}): ScoreBreakdown {
  const { extracted, modules, config } = input;

  const completenessReport = completeness(extracted);
  const consistency = consistencyRatio(modules);

  const ratios: Record<string, { ratio: number; note: string }> = {
    sourceCredibility: {
      ratio: moduleById(modules, "authenticity")?.score ?? 0,
      note: "Organiser identity, official presence and quoted evidence matching the page.",
    },
    application: {
      ratio: moduleById(modules, "application")?.score ?? 0,
      note: "Apply link reachability, redirect destination and page relevance.",
    },
    relevance: {
      ratio: moduleById(modules, "relevance")?.score ?? 0,
      note: "A real competition with a merit-based reward.",
    },
    completeness: {
      ratio: completenessReport.score,
      note: `${completenessReport.present.length} of ${completenessReport.present.length + completenessReport.missing.length} expected fields present.`,
    },
    deadline: {
      ratio: moduleById(modules, "deadline")?.score ?? 0,
      note: "Explicit deadline, still open, no contradictory dates.",
    },
    consistency: {
      ratio: consistency.ratio,
      note:
        consistency.contradictions === 0
          ? "No contradictions between the claims on the page."
          : `${consistency.contradictions} contradiction(s) between claims.`,
    },
    image: {
      ratio: moduleById(modules, "image")?.score ?? 0.5,
      note: "Flyer or cover image present and consistent with the announcement.",
    },
  };

  const criteria = SCORE_CRITERIA.map((id) => {
    const weight = config.weights[id] ?? 0;
    const ratio = Math.max(0, Math.min(1, ratios[id].ratio));
    return {
      id,
      weight,
      ratio: round1(ratio * 100) / 100,
      points: round1(weight * ratio),
      note: ratios[id].note,
    };
  });

  const total = criteria.reduce((sum, criterion) => sum + criterion.points, 0);

  return {
    total: Math.max(0, Math.min(100, round1(total))),
    criteria,
  };
}

/** How a criterion is described in the dashboard. */
export function criterionLabel(id: keyof typeof CRITERION_LABELS): string {
  return CRITERION_LABELS[id];
}

export type ScoreSummary = { total: number; weakest: Array<{ id: string; points: number; weight: number }> };

/** The criteria that cost the most points, for the "why is this 78?" question. */
export function explainScore(breakdown: ScoreBreakdown): ScoreSummary {
  const weakest = breakdown.criteria
    .map((criterion) => ({ id: criterion.id, lost: round1(criterion.weight - criterion.points), points: criterion.points, weight: criterion.weight }))
    .filter((criterion) => criterion.lost > 0)
    .sort((a, b) => b.lost - a.lost)
    .slice(0, 3)
    .map(({ id, points, weight }) => ({ id, points, weight }));

  return { total: breakdown.total, weakest };
}
