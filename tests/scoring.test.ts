import { describe, expect, it } from "vitest";
import { decide } from "../lib/engine/decide";
import { DEFAULT_ENGINE_CONFIG, mergeEngineConfig, validateWeights } from "../lib/engine/config";
import { scoreOpportunity } from "../lib/engine/score";
import type { Finding, VerificationModule, VerificationModuleId } from "../lib/engine/types";
import { buildExtraction } from "./fixtures";

function mod(
  id: VerificationModuleId,
  status: VerificationModule["status"],
  score: number,
  findings: Finding[] = [],
  critical = true,
  data?: Record<string, unknown>,
): VerificationModule {
  return {
    id,
    status,
    score,
    critical,
    findings: findings.length ? findings : [{ code: `${id}.ok`, status, message: `${id} ${status}` }],
    data,
  };
}

const failing = (code: string, message = code): Finding => ({ code, status: "fail", message });
const warning = (code: string, message = code): Finding => ({ code, status: "warn", message });

/** A complete, healthy set of module results. */
function healthyModules(overrides: Partial<Record<VerificationModuleId, VerificationModule>> = {}) {
  const base: VerificationModule[] = [
    // Grounding data is what the consistency criterion reads; a module that reports no
    // grounding leaves consistency at its neutral midpoint, not at a perfect 1.
    mod("authenticity", "pass", 1, [], true, { grounding: { ratio: 1 } }),
    mod("relevance", "pass", 1),
    mod("application", "pass", 1),
    mod("deadline", "pass", 1),
    mod("location", "pass", 1),
    mod("prize", "pass", 1, [], false),
    mod("image", "pass", 1, [], false),
    mod("duplicate", "pass", 1),
  ];
  return base.map((module) => overrides[module.id] ?? module);
}

const fullExtraction = buildExtraction("https://example.com/hack", {
  title: "Lagos Build Weekend",
  description: "A 48-hour payments hackathon.",
  opportunityType: "hackathon",
  category: "Nigerian hackathons",
  subcategory: "Fintech",
  tracks: "Fintech, Payments",
  organiser: "Yaba Builders",
  organiserWebsite: "https://yababuilders.example",
  prizeAmount: "2500000",
  prizeCurrency: "NGN",
  prizeDistribution: "Three winning teams",
  eligibility: "Teams of 2-4 in Nigeria",
  teamSize: "2-4",
  applicationOpens: "2026-12-01",
  applicationDeadline: "2027-01-22",
  eventStart: "2027-02-12",
  eventEnd: "2027-02-14",
  eventFormat: "in_person",
  venue: "Yaba, Lagos",
  city: "Lagos",
  state: "Lagos",
  country: "NG",
  applicationUrl: "https://yababuilders.example/apply",
  officialUrl: "https://example.com/hack",
  flyerUrl: "https://yababuilders.example/flyer.jpg",
});

describe("scoring", () => {
  it("is deterministic: the same evidence always gives the same score", () => {
    const input = { extracted: fullExtraction, modules: healthyModules(), config: DEFAULT_ENGINE_CONFIG };
    const first = scoreOpportunity(input);
    const second = scoreOpportunity(input);
    expect(first.total).toBe(second.total);
    expect(first.total).toBe(100);
  });

  it("adds up to at most 100 and never goes negative", () => {
    const worst = scoreOpportunity({
      extracted: fullExtraction,
      modules: healthyModules({
        authenticity: mod("authenticity", "fail", 0, [failing("authenticity.source_unavailable")]),
        application: mod("application", "fail", 0, [failing("application.dead_link")]),
        relevance: mod("relevance", "fail", 0, [failing("relevance.no_reward")]),
        deadline: mod("deadline", "fail", 0, [failing("deadline.expired")]),
        location: mod("location", "fail", 0, [failing("location.not_nigerian")]),
        prize: mod("prize", "fail", 0, [failing("prize.none_stated")], false),
        image: mod("image", "fail", 0, [failing("image.unrelated")], false),
      }),
      config: DEFAULT_ENGINE_CONFIG,
    });
    expect(worst.total).toBeGreaterThanOrEqual(0);
    expect(worst.total).toBeLessThan(30);
  });

  it("weights each criterion exactly as configured", () => {
    const breakdown = scoreOpportunity({
      extracted: fullExtraction,
      modules: healthyModules(),
      config: DEFAULT_ENGINE_CONFIG,
    });
    const byId = Object.fromEntries(breakdown.criteria.map((criterion) => [criterion.id, criterion]));
    expect(byId.sourceCredibility.weight).toBe(25);
    expect(byId.application.weight).toBe(20);
    expect(byId.relevance.weight).toBe(15);
    expect(byId.completeness.weight).toBe(15);
    expect(byId.deadline.weight).toBe(10);
    expect(byId.consistency.weight).toBe(10);
    expect(byId.image.weight).toBe(5);
    expect(breakdown.criteria.reduce((sum, criterion) => sum + criterion.weight, 0)).toBe(100);
  });

  it("penalises contradictions between claims", () => {
    const clean = scoreOpportunity({ extracted: fullExtraction, modules: healthyModules(), config: DEFAULT_ENGINE_CONFIG });
    const contradictory = scoreOpportunity({
      extracted: fullExtraction,
      modules: healthyModules({
        location: mod("location", "warn", 0.6, [warning("location.city_venue_conflict")]),
        deadline: mod("deadline", "warn", 0.6, [warning("deadline.after_event")]),
      }),
      config: DEFAULT_ENGINE_CONFIG,
    });
    expect(contradictory.total).toBeLessThan(clean.total);
  });

  it("marks down a listing with missing optional fields instead of zeroing it", () => {
    const sparse = buildExtraction("https://example.com/hack", {
      title: "Some hackathon",
      description: "Short.",
      applicationDeadline: "2027-01-22",
      eventStart: "2027-02-12",
      eventEnd: "2027-02-14",
      organiser: "Someone",
      applicationUrl: "https://example.com/apply",
      eventFormat: "remote",
    });
    const breakdown = scoreOpportunity({
      extracted: sparse,
      modules: healthyModules({ image: mod("image", "warn", 0.5, [warning("image.missing")], false) }),
      config: DEFAULT_ENGINE_CONFIG,
    });
    expect(breakdown.total).toBeGreaterThan(50);
    expect(breakdown.total).toBeLessThan(100);
  });
});

describe("configuration", () => {
  it("validates that weights total 100", () => {
    expect(validateWeights(DEFAULT_ENGINE_CONFIG.weights).ok).toBe(true);
    expect(validateWeights({ ...DEFAULT_ENGINE_CONFIG.weights, image: 50 }).ok).toBe(false);
  });

  it("never lets the review threshold sit above the publish threshold", () => {
    const merged = mergeEngineConfig({ publishThreshold: 80, reviewThreshold: 95 });
    expect(merged.reviewThreshold).toBeLessThanOrEqual(merged.publishThreshold);
  });

  it("ignores nonsense overrides rather than trusting them", () => {
    const merged = mergeEngineConfig({
      publishThreshold: Number.NaN,
      maxQueriesPerRun: -5,
      categories: [],
    } as never);
    expect(merged.publishThreshold).toBe(DEFAULT_ENGINE_CONFIG.publishThreshold);
    expect(merged.maxQueriesPerRun).toBeGreaterThanOrEqual(1);
    expect(merged.categories.length).toBeGreaterThan(0);
  });
});

describe("decision", () => {
  const config = DEFAULT_ENGINE_CONFIG;

  it("publishes a high score with no blocking failure", () => {
    const record = decide({ score: 92, modules: healthyModules(), config });
    expect(record.decision).toBe("publish");
    expect(record.blocking).toHaveLength(0);
  });

  it("never lets a high score override a critical failure", () => {
    const record = decide({
      score: 98,
      modules: healthyModules({
        location: mod("location", "fail", 0.9, [failing("location.not_nigerian", "Held in Nairobi.")]),
      }),
      config,
    });
    expect(record.decision).toBe("reject");
    expect(record.blocking).toContain("location.not_nigerian");
    expect(record.reasons.join(" ")).toContain("Nairobi");
  });

  it("holds the 70-84 band for corroboration", () => {
    const record = decide({ score: 78, modules: healthyModules(), config });
    expect(record.decision).toBe("quarantine");
    expect(record.blocking).toContain("score.below_publish_threshold");
  });

  it("rejects an expired call whatever it scored", () => {
    const record = decide({
      score: 88,
      modules: healthyModules({
        deadline: mod("deadline", "fail", 0.1, [failing("deadline.expired", "Applications closed 10 days ago.")]),
      }),
      config,
    });
    expect(record.decision).toBe("reject");
  });

  it("quarantines when the source could not be retrieved, rather than crying fraud", () => {
    const record = decide({
      score: 95,
      modules: healthyModules({
        authenticity: mod("authenticity", "fail", 0.2, [failing("authenticity.source_unavailable")]),
      }),
      config,
    });
    expect(record.decision).toBe("quarantine");
  });

  it("merges a duplicate without publishing it", () => {
    const record = decide({
      score: 99,
      modules: healthyModules({
        duplicate: mod("duplicate", "fail", 0, [failing("duplicate.certain", "Already published as 402917.")]),
      }),
      config,
    });
    expect(record.decision).toBe("duplicate");
  });

  it("quarantines below the review threshold when the defects are unverified", () => {
    const record = decide({
      score: 61,
      modules: healthyModules({
        prize: mod("prize", "warn", 0.4, [warning("prize.none_stated")], false),
        image: mod("image", "warn", 0.5, [warning("image.missing")], false),
      }),
      config,
    });
    expect(record.decision).toBe("quarantine");
  });

  it("rejects below the review threshold when nothing at all verified", () => {
    const record = decide({ score: 40, modules: healthyModules(), config });
    expect(record.decision).toBe("reject");
  });

  it("honours the kill switch", () => {
    const record = decide({
      score: 97,
      modules: healthyModules(),
      config: { ...config, autoPublish: false },
    });
    expect(record.decision).toBe("quarantine");
    expect(record.blocking).toContain("config.auto_publish_off");
  });
});
