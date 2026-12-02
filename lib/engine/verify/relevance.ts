/* B. Relevance — is this actually a competitive opportunity?
 *
 * A hackathon directory that lists webinars is worse than an empty one. This module draws
 * the line: there must be a competition, and there must be a merit-based reward — cash,
 * an award, a placement, incubation. A conference with no competitive element is out. */

import type { VerificationModule } from "../types";
import { finding, moduleResult, type VerifyContext } from "./shared";

/** Merit-based reward language. */
const REWARD_SIGNALS: Array<{ pattern: RegExp; weight: number; label: string }> = [
  { pattern: /\bcash prize|\bprize pool|₦|₦|ngn\s?[\d,]+|\$\s?[\d,]+/i, weight: 3, label: "cash prize" },
  { pattern: /\bprizes?\b/i, weight: 2, label: "prize" },
  { pattern: /\bawards?\b/i, weight: 2, label: "award" },
  { pattern: /\bwinners?\b/i, weight: 1, label: "winner" },
  { pattern: /\b(runner.?up|first place|second place|third place|placement)\b/i, weight: 2, label: "placement" },
  { pattern: /\bgrant\b|\bseed funding\b|\bequity.free\b/i, weight: 2, label: "grant" },
  { pattern: /\bincubat|\baccelerat/i, weight: 1, label: "incubation" },
  { pattern: /\bscholarship|\bfellowship\b/i, weight: 1, label: "scholarship" },
  { pattern: /\bjudg(e|es|ing)\b|\bshortlist|\bdemo day\b/i, weight: 1, label: "judging" },
];

/** Things that are not competitions, even when they call themselves a challenge. */
const EXCLUSIONS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bwebinar\b/i, label: "a webinar" },
  { pattern: /\b(online )?course\b|\bcurriculum\b|\blessons?\b/i, label: "a course" },
  { pattern: /\bbootcamp\b|\btraining (programme|program)\b/i, label: "a training programme" },
  { pattern: /\bjob (opening|vacancy|advert)\b|\bwe are hiring\b|\bsalary\b|\bfull.time role\b/i, label: "a job advertisement" },
  { pattern: /\bmeetup\b|\bcommunity hangout\b|\bnetworking (event|mixer)\b/i, label: "a meetup" },
  { pattern: /\bsummit\b|\bconference\b/i, label: "a conference" },
  { pattern: /\b(sale|discount|promo code|giveaway)\b/i, label: "a promotion" },
];

/** Words that only make sense if something is being submitted and judged. */
const COMPETITION_SIGNALS = [
  /\bsubmissions?\b/i, /\bapply\b|\bapplications?\b/i, /\bregister\b/i, /\bentry\b/i,
  /\bchallenge\b/i, /\bcompetition\b/i, /\bcontest\b/i, /\bhackathon\b/i, /\bpitch\b/i,
  /\bparticipants?\b/i, /\bteams?\b/i,
];

export function verifyRelevance(ctx: VerifyContext): VerificationModule {
  const findings = [];
  const { extracted } = ctx;
  const text = [ctx.page.text, ...ctx.sources.map((source) => source.text)].join("\n");

  const rewards = REWARD_SIGNALS.filter((signal) => signal.pattern.test(text));
  const rewardWeight = rewards.reduce((sum, signal) => sum + signal.weight, 0);
  const exclusions = EXCLUSIONS.filter((entry) => entry.pattern.test(text));
  const competitionSignals = COMPETITION_SIGNALS.filter((pattern) => pattern.test(text)).length;

  /* An explicit extracted prize is stronger evidence than any keyword. */
  const explicitPrize =
    Boolean(extracted.prizeAmount.value) &&
    (extracted.prizeAmount.kind === "explicit" || extracted.prizeDistribution.kind === "explicit");
  const namedType = extracted.opportunityType.value && extracted.opportunityType.value !== "other";

  if (competitionSignals === 0) {
    findings.push(
      finding("relevance.no_competition", "fail", "Nothing on the page describes entering, submitting to or being judged in a competition."),
    );
  }

  if (!rewards.length && !explicitPrize) {
    findings.push(
      finding("relevance.no_reward", "fail", "No prize, award, placement or other merit-based reward is stated."),
    );
  } else {
    findings.push(
      finding(
        "relevance.reward_found",
        "pass",
        `Merit-based reward stated: ${(explicitPrize ? ["cash prize"] : rewards.map((r) => r.label)).slice(0, 3).join(", ")}.`,
      ),
    );
  }

  /* A conference is only relevant when it also runs a competition with a reward. */
  const looksLikeConference = exclusions.some((entry) => entry.label === "a conference");
  if (looksLikeConference && rewardWeight < 3 && !explicitPrize) {
    findings.push(
      finding("relevance.conference_only", "fail", "This reads as a conference without a competitive award."),
    );
  }

  for (const exclusion of exclusions) {
    if (exclusion.label === "a conference") continue;
    if (exclusion.label === "a meetup" && competitionSignals >= 3) continue;
    findings.push(
      finding("relevance.excluded_kind", "fail", `This page is ${exclusion.label}, not a competitive opportunity.`),
    );
    break;
  }

  if (!namedType) {
    findings.push(
      finding("relevance.type_unknown", "warn", "The opportunity type could not be classified beyond \"other\"."),
    );
  } else {
    findings.push(finding("relevance.type_known", "pass", `Classified as ${extracted.opportunityType.value}.`));
  }

  const hasFail = findings.some((item) => item.status === "fail");
  const rewardScore = Math.min(1, rewardWeight / 6);
  const competitionScore = Math.min(1, competitionSignals / 4);
  const cleanScore = exclusions.length === 0 ? 1 : hasFail ? 0.1 : 0.6;

  return moduleResult({
    id: "relevance",
    critical: true,
    findings,
    score: hasFail ? Math.min(0.3, rewardScore * 0.5) : rewardScore * 0.45 + competitionScore * 0.3 + cleanScore * 0.25,
    data: {
      rewardSignals: rewards.map((signal) => signal.label),
      exclusions: exclusions.map((entry) => entry.label),
      competitionSignals,
      explicitPrize: Boolean(explicitPrize),
    },
  });
}
