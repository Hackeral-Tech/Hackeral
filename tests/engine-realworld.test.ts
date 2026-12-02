/* Real-world pages, not fixtures.
 *
 * These are the phrasings ordinary Nigerian hackathon pages actually use. They exist
 * because a verification engine that rejects a genuine call is worse than one that misses
 * it: the directory looks broken and nobody can tell why. */

import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINE_CONFIG } from "../lib/engine/config";
import type { FetchedPage } from "../lib/engine/fetch";
import { verifyRelevance } from "../lib/engine/verify/relevance";
import { verifyLocation } from "../lib/engine/verify/location";
import { verifyAuthenticity } from "../lib/engine/verify/authenticity";
import { decide } from "../lib/engine/decide";
import type { VerifyContext } from "../lib/engine/verify/shared";
import { buildExtraction, iso } from "./fixtures";

function page(url: string, text: string): FetchedPage {
  return {
    ok: true, requestedUrl: url, finalUrl: url, status: 200, contentType: "text/html",
    title: "t", description: "", text, imageUrl: null, links: [], redirectsOffDomain: false,
    error: null, fetchedAt: new Date().toISOString(),
  };
}

function ctx(overrides: Partial<VerifyContext> & { url?: string; text?: string } = {}): VerifyContext {
  const url = overrides.url ?? "https://buildhubs.example/lagos-ai-hackathon";
  const text =
    overrides.text ??
    "The Lagos AI Hackathon is a 48-hour build. Teams submit a demo and judges pick winners. Prize pool 3000000 NGN.";
  const p = page(url, text);
  return {
    extracted:
      overrides.extracted ??
      buildExtraction(url, {
        title: "Lagos AI Hackathon",
        description: "A 48-hour AI hackathon in Lagos.",
        opportunityType: "ai_competition",
        organiser: "BuildHubs",
        applicationDeadline: iso(30),
        eventStart: iso(45),
        eventEnd: iso(47),
        eventFormat: "in_person",
        city: "Lagos",
        state: "Lagos",
        country: "NG",
        prizeAmount: "3000000",
        prizeCurrency: "NGN",
      }),
    page: p,
    sources: overrides.sources ?? [p],
    config: overrides.config ?? DEFAULT_ENGINE_CONFIG,
    today: overrides.today ?? iso(0),
    existing: overrides.existing ?? [],
    io: overrides.io,
  };
}

describe("relevance must not reject a genuine call for its wording", () => {
  it("accepts a hackathon page that says “of course”", async () => {
    const text =
      "The Lagos AI Hackathon is a 48-hour build for teams shipping AI products. " +
      "Of course, food and power are provided all weekend. " +
      "Teams submit a demo, judges score it, and the winners share a 3000000 NGN prize pool.";
    const result = await verifyRelevance(ctx({ text }));
    expect(result.findings.map((f) => f.code)).not.toContain("relevance.excluded_kind");
    expect(result.status).toBe("pass");
  });

  it("accepts a hackathon held in a “conference centre”", async () => {
    const text =
      "Join the Kano Agri Code hackathon at the Kano Conference Centre. " +
      "Applications are open. Teams build tools for smallholder farmers. " +
      "The winning team receives 1500000 NGN and incubation support.";
    const result = await verifyRelevance(ctx({ url: "https://agrilab.example/kano", text }));
    expect(result.status).toBe("pass");
  });

  it("accepts a page that also mentions a webinar in passing", async () => {
    const text =
      "Lagos Build Weekend is a 48-hour hackathon. We run a prep webinar the week before. " +
      "Teams submit a demo; judges pick three winners who split 2500000 NGN.";
    const result = await verifyRelevance(ctx({ text }));
    expect(result.status).toBe("pass");
  });

  it("still rejects an actual course", async () => {
    const text =
      "Enrol in our online course on product management. The curriculum covers roadmaps and discovery. " +
      "Lessons are released weekly and you receive a certificate of completion.";
    const result = await verifyRelevance(
      ctx({
        url: "https://learn.example/course",
        text,
        extracted: buildExtraction("https://learn.example/course", { title: "Product management course", opportunityType: "other" }),
      }),
    );
    expect(result.status).toBe("fail");
    expect(result.findings.map((f) => f.code)).toContain("relevance.excluded_kind");
  });

  it("still rejects a webinar whose whole purpose is the webinar", async () => {
    const text =
      "Join our free webinar on product management. Attendees receive a certificate of attendance. " +
      "Register to save your seat.";
    const result = await verifyRelevance(
      ctx({
        url: "https://learn.example/webinar",
        text,
        extracted: buildExtraction("https://learn.example/webinar", { title: "Free webinar", opportunityType: "other" }),
      }),
    );
    expect(result.status).toBe("fail");
  });
});

describe("“we could not establish it” must quarantine, not reject", () => {
  it("quarantines when the page names no organiser", async () => {
    const missingOrganiser = ctx({
      extracted: buildExtraction("https://buildhubs.example/lagos-ai-hackathon", {
        title: "Lagos AI Hackathon",
        description: "A 48-hour AI hackathon.",
        opportunityType: "ai_competition",
        applicationDeadline: iso(30),
        eventStart: iso(45),
        eventEnd: iso(47),
        eventFormat: "in_person",
        city: "Lagos",
        country: "NG",
      }),
    });
    const authenticity = verifyAuthenticity(missingOrganiser);
    expect(authenticity.findings.map((f) => f.code)).toContain("authenticity.organiser_missing");

    const record = decide({ score: 86, modules: [authenticity], config: DEFAULT_ENGINE_CONFIG });
    expect(record.decision).toBe("quarantine");
  });

  it("quarantines an in-person call whose city is missing, instead of rejecting it", async () => {
    const noCity = ctx({
      extracted: buildExtraction("https://buildhubs.example/mystery", {
        title: "Build Weekend",
        description: "A 48-hour hackathon.",
        opportunityType: "hackathon",
        organiser: "BuildHubs",
        applicationDeadline: iso(30),
        eventStart: iso(45),
        eventEnd: iso(47),
        eventFormat: "in_person",
      }),
    });
    const location = verifyLocation(noCity);
    const codes = location.findings.map((f) => f.code);
    expect(codes).toContain("location.no_place");

    const record = decide({ score: 84, modules: [location], config: DEFAULT_ENGINE_CONFIG });
    expect(record.decision).toBe("quarantine");
  });

  it("still rejects a call that is clearly held outside Nigeria", async () => {
    const nairobi = ctx({
      url: "https://nairobi.example/fintech-sprint",
      text: "The Nairobi Fintech Sprint is held in Westlands, Nairobi, Kenya.",
      extracted: buildExtraction("https://nairobi.example/fintech-sprint", {
        title: "Nairobi Fintech Sprint",
        description: "A fintech sprint.",
        eventFormat: "in_person",
        city: "Nairobi",
        state: "Nairobi",
        country: "KE",
        venue: "Westlands, Nairobi",
        organiser: "Nairobi Fintech",
        applicationDeadline: iso(30),
      }),
    });
    const location = verifyLocation(nairobi);
    const record = decide({ score: 88, modules: [location], config: DEFAULT_ENGINE_CONFIG });
    expect(record.decision).toBe("reject");
  });
});
