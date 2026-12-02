/* End-to-end pipeline tests.
 *
 * The real `processCandidate` runs: real fetch wrapper, real Gemini client, real
 * verification modules, real scorer, real decider, real publisher. Only two things are
 * replaced — the network (fixtures) and Firestore (an in-memory double) — so this is the
 * closest thing to the acceptance run that can execute without live credentials. */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_ENGINE_CONFIG } from "../lib/engine/config";
import { processCandidate, runMonitor } from "../lib/engine/run";
import { candidateIdFor, getCandidate, upsertDiscoveredCandidate } from "../lib/engine/store";
import { canonicalizeUrl, lagosToday } from "../lib/engine/url";
import type { EngineConfig } from "../lib/engine/types";
import { fakeDb, type FakeFirestore } from "./support/fake-firestore";
import { installNetwork } from "./support/network";
import {
  duplicateFixture,
  expiredFixture,
  iso,
  uncertainFixture,
  validFixture,
  webinarFixture,
  type PageFixture,
} from "./fixtures";

const TODAY = lagosToday();
const config: EngineConfig = { ...DEFAULT_ENGINE_CONFIG, weights: { ...DEFAULT_ENGINE_CONFIG.weights } };

let db: FakeFirestore;
let restore: (() => void) | null = null;

beforeEach(() => {
  db = fakeDb();
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "gemini-test";
});

afterEach(() => {
  restore?.();
  restore = null;
  delete process.env.AI_API_KEY;
  delete process.env.AI_MODEL;
});

async function seed(fixture: PageFixture, category = "nigeria-hackathons"): Promise<string> {
  const { id } = await upsertDiscoveredCandidate(db as never, {
    url: canonicalizeUrl(fixture.url),
    originalUrl: fixture.url,
    domain: new URL(fixture.url).hostname,
    title: fixture.extraction.title.value ?? "Untitled",
    snippet: "fixture",
    provider: "exa",
    query: "hackathon in Nigeria applications open",
    category,
    fingerprint: "fixture-fingerprint",
    discoveryScore: 0.8,
  });
  return id;
}

async function run(fixture: PageFixture, overrides: Partial<Parameters<typeof installNetwork>[0]> = {}) {
  restore = installNetwork({
    pageUrl: fixture.url,
    pageHtml: fixture.html,
    applyUrl: fixture.applyUrl,
    applicationHtml: fixture.applicationHtml,
    imageUrl: fixture.imageUrl,
    extraction: fixture.extraction,
    ...overrides,
  }).restore;

  const id = await seed(fixture);
  const candidate = await getCandidate(db as never, id);
  expect(candidate).not.toBeNull();

  const outcome = await processCandidate({
    db: db as never,
    candidate: candidate!,
    config,
    today: TODAY,
    revalidate: false,
  });

  return { id, outcome, candidate: await getCandidate(db as never, id) };
}

describe("acceptance: a verified Nigerian hackathon publishes itself", () => {
  it("publishes, with evidence, assets, a version and an organiser", async () => {
    const fixture = validFixture();
    const { id, outcome } = await run(fixture);

    expect(outcome.outcome).toBe("published");

    const events = db.all("events");
    expect(events).toHaveLength(1);
    const event = events[0];

    // The public directory's contract.
    expect(event.status).toBe("published");
    expect(event.code).toMatch(/^\d{6}$/);
    expect(event.title).toBe("Lagos Build Weekend");
    expect(event.city).toBe("Lagos");
    expect(event.deadline).toBe(fixture.extraction.applicationDeadline.value);
    expect(event.applyUrl).toBe(fixture.applyUrl);
    expect(event.format).toBe("In person");
    expect(event.prize).toContain("2,500,000");

    // The engine's own fields.
    expect(event.score).toBeGreaterThanOrEqual(config.publishThreshold);
    expect(event.scoreBreakdown.total).toBe(event.score);
    expect(event.decision.decision).toBe("publish");
    expect(event.lifecycleStatus === "open" || event.lifecycleStatus === "closing_soon").toBe(true);
    expect(event.auto).toBe(true);
    expect(event.source).toBe("engine");
    expect(event.candidateId).toBe(id);
    expect(Array.isArray(event.verificationSummary)).toBe(true);
    expect(event.verificationSummary).toHaveLength(8);

    // Evidence trail.
    expect(db.all("organisers")).toHaveLength(1);
    expect(db.sub("events", event.__id, "sources").length).toBeGreaterThanOrEqual(1);
    expect(db.sub("events", event.__id, "versions")).toHaveLength(1);
    expect(db.sub("events", event.__id, "assets").length).toBeGreaterThanOrEqual(1);
    expect(db.all("verificationResults")).toHaveLength(1);
    expect(db.all("verificationLogs").length).toBeGreaterThanOrEqual(1);

    // The candidate is settled and linked.
    const candidate = await getCandidate(db as never, id);
    expect(candidate?.status).toBe("published");
    expect(candidate?.publishedCode).toBe(event.code);
    expect(candidate?.publishedEventId).toBe(event.__id);
  });

  it("keeps the verification evidence that justified the decision", async () => {
    await run(validFixture());
    const verification = db.all("verificationResults")[0];
    const modules = verification.modules as Array<{ id: string; status: string; findings: unknown[] }>;

    expect(modules.map((module) => module.id).sort()).toEqual(
      ["application", "authenticity", "deadline", "duplicate", "image", "location", "prize", "relevance"],
    );
    // Every module that did the work left findings behind.
    for (const module of modules) {
      expect(module.findings.length).toBeGreaterThan(0);
    }
    const breakdown = verification.breakdown as { criteria: Array<{ id: string; weight: number }> };
    expect(breakdown.criteria.reduce((sum, criterion) => sum + criterion.weight, 0)).toBe(100);
  });

  it("records API consumption so quotas can be watched", async () => {
    await run(validFixture());
    const usage = db.all("engineUsage");
    expect(usage).toHaveLength(1);
    expect(usage[0].providers.gemini.requests).toBeGreaterThanOrEqual(1);
    expect(usage[0].providers.gemini.promptTokens).toBeGreaterThan(0);
  });
});

describe("acceptance: invalid candidates are rejected with an explicit reason", () => {
  it("rejects an expired call", async () => {
    const { id, outcome, candidate } = await run(expiredFixture());
    expect(outcome.outcome).toBe("rejected");
    expect(db.all("events")).toHaveLength(0);

    expect(candidate?.status).toBe("rejected");
    expect(candidate?.rejectionReason ?? "").toMatch(/closed/i);
    expect(candidate?.decision?.blocking).toContain("deadline.expired");
  });

  it("rejects a webinar", async () => {
    const { outcome, candidate } = await run(webinarFixture());
    expect(outcome.outcome).toBe("rejected");
    expect(candidate?.decision?.blocking.some((code) => code.startsWith("relevance."))).toBe(true);
    expect(db.all("events")).toHaveLength(0);
  });

  it("rejects a dead application link even when everything else looks fine", async () => {
    const { outcome, candidate } = await run(validFixture(), { applyStatus: 404 });
    expect(outcome.outcome).toBe("rejected");
    expect(candidate?.decision?.blocking).toContain("application.dead_link");
  });
});

describe("acceptance: uncertain candidates are quarantined, not accused", () => {
  it("quarantines a call with no deadline and an unverifiable apply link", async () => {
    const { id, outcome, candidate } = await run(uncertainFixture(), { applyStatus: 403 });

    expect(outcome.outcome).toBe("quarantined");
    expect(db.all("events")).toHaveLength(0);

    expect(candidate?.status).toBe("quarantined");
    expect(candidate?.quarantineReason).toBeTruthy();
    expect(candidate?.decision?.decision).toBe("quarantine");
    expect(candidate?.score).toBeLessThan(config.publishThreshold);
    // A quarantine is a "come back later", not a verdict.
    expect(candidate?.nextAttemptAt).toBeTruthy();
    expect(candidate?.rejectionReason).toBeNull();

    // The evidence is still on record for the founder to inspect.
    expect(db.all("verificationResults")).toHaveLength(1);
    const verification = db.all("verificationResults")[0];
    expect(verification.decision.decision).toBe("quarantine");
    expect((verification.decision.reasons as string[]).length).toBeGreaterThan(0);
  });
});

describe("acceptance: a re-announcement merges instead of duplicating", () => {
  it("records the second source on the existing listing and publishes nothing new", async () => {
    const original = validFixture();
    const first = await run(original);
    expect(first.outcome.outcome).toBe("published");

    const event = db.all("events")[0];
    const sourcesBefore = db.sub("events", event.__id, "sources").length;

    restore?.();
    const second = await run(duplicateFixture());

    expect(second.outcome.outcome).toBe("duplicate");
    expect(db.all("events")).toHaveLength(1);
    expect(db.sub("events", event.__id, "sources").length).toBe(sourcesBefore + 1);

    const duplicateCandidate = await getCandidate(db as never, second.id);
    expect(duplicateCandidate?.status).toBe("duplicate");
    expect(duplicateCandidate?.duplicateOfEventId).toBe(event.__id);
  });
});

describe("acceptance: monitoring notices a changed deadline", () => {
  it("detects the extension, updates the listing and keeps a version", async () => {
    const fixture = validFixture();
    const { outcome } = await run(fixture);
    expect(outcome.outcome).toBe("published");

    const event = db.all("events")[0];
    const originalDeadline = event.deadline as string;
    const versionsBefore = db.sub("events", event.__id, "versions").length;

    // The organiser pushes the deadline back by a week.
    const movedDeadline = iso(52);
    const updatedHtml = fixture.html.replaceAll(originalDeadline, movedDeadline);
    const updatedExtraction = {
      ...fixture.extraction,
      applicationDeadline: {
        ...fixture.extraction.applicationDeadline,
        value: movedDeadline,
        evidenceText: `Applications close ${movedDeadline}`,
      },
    };

    restore?.();
    restore = installNetwork({
      pageUrl: fixture.url,
      pageHtml: updatedHtml,
      applyUrl: fixture.applyUrl,
      applicationHtml: fixture.applicationHtml,
      imageUrl: fixture.imageUrl,
      extraction: updatedExtraction,
    }).restore;

    const result = await runMonitor({ db: db as never, config, timeBudgetMs: 15_000, maxCandidates: 5 });
    expect(result.counters.changed).toBe(1);

    const updated = db.all("events")[0];
    expect(updated.deadline).toBe(movedDeadline);
    expect(updated.deadlineChangedAt).toBeTruthy();
    expect(updated.lastMonitoredAt).toBeTruthy();

    const versions = db.sub("events", event.__id, "versions");
    expect(versions.length).toBe(versionsBefore + 1);
    const latest = versions.find((version) => version.reason === "monitored_change");
    expect(latest).toBeTruthy();
    expect(String(latest?.note ?? "")).toMatch(/Deadline moved/);

    // The change is on the audit log too.
    const log = db.all("verificationLogs").find((entry) => entry.stage === "monitor");
    expect(log).toBeTruthy();
  });
});

describe("candidate identity", () => {
  it("is the canonical URL, so two shares of one page are one candidate", async () => {
    const fixture = validFixture();
    const first = await upsertDiscoveredCandidate(db as never, {
      url: fixture.url,
      originalUrl: fixture.url,
      domain: "yababuilders.example",
      title: "Lagos Build Weekend",
      snippet: "",
      provider: "exa",
      query: "q1",
      category: "nigeria-hackathons",
      fingerprint: "f",
      discoveryScore: 0.5,
    });
    const second = await upsertDiscoveredCandidate(db as never, {
      url: `https://www.yababuilders.example/lagos-build-weekend/?utm_source=x`,
      originalUrl: fixture.url,
      domain: "yababuilders.example",
      title: "Lagos Build Weekend",
      snippet: "",
      provider: "exa",
      query: "q2",
      category: "nigeria-hackathons",
      fingerprint: "f",
      discoveryScore: 0.5,
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(first.id).toBe(second.id);
    expect(first.id).toBe(candidateIdFor(fixture.url));

    const candidate = await getCandidate(db as never, first.id);
    expect(candidate?.queries).toEqual(["q1", "q2"]);
  });
});
