import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINE_CONFIG } from "../lib/engine/config";
import type { FetchedPage } from "../lib/engine/fetch";
import { runVerification } from "../lib/engine/verify";
import type { VerifyContext } from "../lib/engine/verify/shared";
import { verifyAuthenticity } from "../lib/engine/verify/authenticity";
import { verifyRelevance } from "../lib/engine/verify/relevance";
import { verifyDeadline } from "../lib/engine/verify/deadline";
import { verifyLocation } from "../lib/engine/verify/location";
import { verifyDuplicate } from "../lib/engine/verify/duplicate";
import { verifyApplication } from "../lib/engine/verify/application";
import { verifyImage } from "../lib/engine/verify/image";
import { addDays, lagosToday } from "../lib/engine/url";
import { buildExtraction } from "./fixtures";

const TODAY = lagosToday();
const later = (days: number) => addDays(TODAY, days);

function page(url: string, text: string, extra: Partial<FetchedPage> = {}): FetchedPage {
  return {
    ok: true,
    requestedUrl: url,
    finalUrl: url,
    status: 200,
    contentType: "text/html",
    title: "Test page",
    description: "",
    text,
    imageUrl: null,
    links: [],
    redirectsOffDomain: false,
    error: null,
    fetchedAt: new Date().toISOString(),
    ...extra,
  };
}

function context(overrides: Partial<VerifyContext> = {}): VerifyContext {
  const url = "https://yababuilders.example/lagos-build-weekend";
  const text = "Lagos Build Weekend. Applications close soon. Prize pool 2500000 NGN in cash prize. Located in Yaba, Lagos, Nigeria.";

  const defaultPage = page(url, text);
  const resolvedPage = overrides.page ?? defaultPage;

  return {
    extracted:
      overrides.extracted ??
      buildExtraction(url, {
        title: "Lagos Build Weekend",
        description: "A 48-hour hackathon.",
        opportunityType: "hackathon",
        organiser: "Yaba Builders",
        organiserWebsite: "https://yababuilders.example",
        applicationDeadline: later(40),
        eventStart: later(60),
        eventEnd: later(62),
        eventFormat: "in_person",
        venue: "Yaba, Lagos",
        city: "Lagos",
        state: "Lagos",
        country: "NG",
        applicationUrl: "https://yababuilders.example/apply",
        prizeAmount: "2500000",
        prizeCurrency: "NGN",
      }),
    page: resolvedPage,
    // Corroborating sources follow the page under test. A stale default here would feed
    // one fixture's text into another fixture's verdict.
    sources: overrides.sources ?? [resolvedPage],
    config: overrides.config ?? DEFAULT_ENGINE_CONFIG,
    today: overrides.today ?? TODAY,
    existing: overrides.existing ?? [],
    knownImageHashes: overrides.knownImageHashes,
    io: overrides.io,
  };
}

describe("relevance", () => {
  it("rejects a webinar", async () => {
    const webinarText =
      "Join our free webinar on product management. This online course covers roadmaps. Attendees receive a certificate of attendance. Register to save your seat.";
    const result = await verifyRelevance(
      context({
        page: page("https://growthschool.example/webinar", webinarText),
        extracted: buildExtraction("https://growthschool.example/webinar", {
          title: "Free webinar",
          opportunityType: "other",
        }),
      }),
    );
    expect(result.status).toBe("fail");
    expect(result.findings.map((finding) => finding.code)).toContain("relevance.excluded_kind");
  });

  it("accepts a hackathon with a cash prize and judges", async () => {
    const text =
      "The Lagos Build Weekend is a 48-hour hackathon. Teams submit a demo. Judges score the demo. The prize pool is 2500000 NGN in cash prize and the winners are announced on demo day.";
    const result = await verifyRelevance(
      context({ page: page("https://yababuilders.example/lagos-build-weekend", text) }),
    );
    expect(result.status).toBe("pass");
    expect(result.score).toBeGreaterThan(0.8);
  });

  it("rejects a conference that has no competition", async () => {
    const text =
      "The annual technology conference brings together leaders. Register for the conference. Speakers include founders from across Africa. Tickets are available now.";
    const result = await verifyRelevance(
      context({
        page: page("https://conf.example/summit", text),
        extracted: buildExtraction("https://conf.example/summit", {
          title: "Technology Summit",
          opportunityType: "other",
        }),
      }),
    );
    expect(result.status).toBe("fail");
  });
});

describe("deadline", () => {
  it("fails an expired call", async () => {
    const result = await verifyDeadline(
      context({
        extracted: buildExtraction("https://example.com/a", {
          title: "Closed Hackathon",
          applicationDeadline: later(-10),
          eventStart: later(-5),
          eventEnd: later(-3),
        }),
      }),
    );
    expect(result.status).toBe("fail");
    expect(result.findings.map((finding) => finding.code)).toContain("deadline.expired");
    expect(result.score).toBeLessThan(0.2);
  });

  it("passes an explicit future deadline", async () => {
    const result = await verifyDeadline(context());
    expect(result.status).toBe("pass");
    expect(result.score).toBeGreaterThan(0.7);
  });

  it("warns, but does not fail, when no deadline is stated", async () => {
    const result = await verifyDeadline(
      context({
        extracted: buildExtraction("https://example.com/a", { title: "Rolling call" }),
      }),
    );
    expect(result.status).toBe("warn");
    expect(result.findings.map((finding) => finding.code)).toContain("deadline.missing");
  });

  it("fails when applications open after they close", async () => {
    const result = await verifyDeadline(
      context({
        extracted: buildExtraction("https://example.com/a", {
          title: "Broken dates",
          applicationOpens: later(30),
          applicationDeadline: later(10),
        }),
      }),
    );
    expect(result.findings.map((finding) => finding.code)).toContain("deadline.opens_after_close");
  });
});

describe("location", () => {
  it("rejects an event held outside Nigeria", async () => {
    const result = verifyLocation(
      context({
        extracted: buildExtraction("https://example.com/a", {
          title: "Nairobi Fintech Sprint",
          eventFormat: "in_person",
          city: "Nairobi",
          state: "Nairobi",
          country: "KE",
          venue: "Westlands, Nairobi",
          organiser: "Nairobi Fintech",
        }),
        page: page("https://example.com/a", "The Nairobi Fintech Sprint is held in Westlands, Nairobi, Kenya."),
      }),
    );
    expect(result.status).toBe("fail");
    expect(result.findings.map((finding) => finding.code)).toContain("location.not_nigerian");
  });

  it("rejects a remote-only call: the directory is in person", async () => {
    const result = verifyLocation(
      context({
        extracted: buildExtraction("https://example.com/a", {
          title: "Global AI Hackathon",
          eventFormat: "remote",
          country: "NG",
        }),
        page: page("https://example.com/a", "A global AI hackathon, remote and open to Nigerians."),
      }),
    );
    expect(result.status).toBe("fail");
    expect(result.findings.map((finding) => finding.code)).toContain("location.not_physical");
  });

  it("warns instead of inventing a venue", async () => {
    const result = verifyLocation(
      context({
        extracted: buildExtraction(
          "https://example.com/a",
          {
            title: "Lagos Build Weekend",
            eventFormat: "in_person",
            city: "Lagos",
            state: "Lagos",
            country: "NG",
            venue: null,
          },
          ["venue"],
        ),
      }),
    );
    expect(result.status).toBe("warn");
    expect(result.findings.map((finding) => finding.code)).toContain("location.venue_missing");
  });
});

describe("duplicate", () => {
  it("catches the same application URL", () => {
    const result = verifyDuplicate(
      context({
        existing: [
          {
            eventId: "evt1",
            code: "402917",
            title: "Lagos Build Weekend",
            organiserName: "Yaba Builders",
            start: later(60),
            applicationUrl: "https://yababuilders.example/apply",
            sourceUrl: null,
            description: null,
          },
        ],
      }),
    );
    expect(result.status).toBe("fail");
    expect(result.findings.map((finding) => finding.code)).toContain("duplicate.certain");
    expect((result.data?.duplicateOf as { code: string }).code).toBe("402917");
  });

  it("passes when nothing matches", () => {
    const result = verifyDuplicate(context());
    expect(result.status).toBe("pass");
    expect(result.score).toBe(1);
  });

  it("catches a re-announcement with a different URL but the same title and dates", () => {
    const result = verifyDuplicate(
      context({
        existing: [
          {
            eventId: "evt2",
            code: "581204",
            title: "Lagos Build Weekend",
            organiserName: "Someone Else",
            start: later(60),
            applicationUrl: "https://another.example/apply",
            sourceUrl: null,
            description: null,
          },
        ],
      }),
    );
    expect(result.status).toBe("fail");
  });
});

describe("application", () => {
  const okFetch = (async (url: string) =>
    page(url, "Apply to the Lagos Build Weekend. Register your team and submit your application before the deadline.", {
      finalUrl: url,
    })) as never;

  it("passes a reachable application page", async () => {
    const result = await verifyApplication(context({ io: { fetchPage: okFetch } }));
    expect(result.status).toBe("pass");
    expect(result.score).toBeGreaterThan(0.7);
  });

  it("fails a dead application link", async () => {
    const deadFetch = (async (url: string) =>
      page(url, "", { ok: false, status: 404, finalUrl: url })) as never;
    const result = await verifyApplication(context({ io: { fetchPage: deadFetch } }));
    expect(result.status).toBe("fail");
    expect(result.findings.map((finding) => finding.code)).toContain("application.dead_link");
  });

  it("warns rather than fails when the site blocks the check", async () => {
    const blockedFetch = (async (url: string) =>
      page(url, "", { ok: false, status: 403, finalUrl: url })) as never;
    const result = await verifyApplication(context({ io: { fetchPage: blockedFetch } }));
    expect(result.status).toBe("warn");
    expect(result.findings.map((finding) => finding.code)).toContain("application.blocked");
  });
});

describe("authenticity", () => {
  it("fails when the quoted evidence is not on the page", async () => {
    const result = verifyAuthenticity(
      context({
        page: page("https://sketchy.example/hack", "Welcome to our website. We sell software."),
        sources: [page("https://sketchy.example/hack", "Welcome to our website. We sell software.")],
        extracted: buildExtraction("https://sketchy.example/hack", {
          title: ["Mega Hackathon 2027", "Mega Hackathon 2027 with a 50 million naira prize"],
          organiser: ["Big Corp", "Organised by Big Corp"],
          applicationDeadline: ["2027-03-01", "Applications close 2027-03-01"],
          prizeAmount: ["50000000", "50 million naira prize"],
        }),
      }),
    );
    expect(result.status).toBe("fail");
    expect(result.findings.map((finding) => finding.code)).toContain("authenticity.evidence_ungrounded");
  });

  it("flags an unidentifiable organiser", async () => {
    const result = verifyAuthenticity(
      context({
        extracted: buildExtraction("https://example.com/x", { title: "Some hackathon" }),
      }),
    );
    expect(result.findings.map((finding) => finding.code)).toContain("authenticity.organiser_missing");
  });
});

describe("image", () => {
  it("does not block publication when there is no flyer", async () => {
    const result = await verifyImage(context());
    expect(result.status).toBe("warn");
    expect(result.critical).toBe(false);
    expect(result.score).toBeGreaterThan(0);
  });
});

describe("the full run", () => {
  it("returns one result per module, in a stable order, even when one throws", async () => {
    const modules = await runVerification(
      context({
        io: {
          fetchPage: (async () => {
            throw new Error("network exploded");
          }) as never,
        },
      }),
    );
    expect(modules.map((module) => module.id)).toEqual([
      "authenticity", "relevance", "application", "deadline", "location", "prize", "image", "duplicate",
    ]);
    const application = modules.find((module) => module.id === "application")!;
    expect(application.status).toBe("warn");
    expect(application.findings[0].code).toBe("application.module_error");
  });
});
