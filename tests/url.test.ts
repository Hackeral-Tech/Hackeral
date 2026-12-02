import { describe, expect, it } from "vitest";
import {
  addDays,
  canonicalizeUrl,
  candidateFingerprint,
  coerceDate,
  contentFingerprint,
  daysBetween,
  domainOf,
  isIsoDate,
  isSocialUrl,
  lagosToday,
  normalizeTitle,
  registrableDomain,
  similarity,
  slugify,
} from "../lib/engine/url";

describe("canonicalizeUrl", () => {
  it("strips tracking parameters that a share button adds", () => {
    const dirty =
      "https://example.com/hackathon/?utm_source=twitter&utm_medium=social&fbclid=abc123&id=7";
    expect(canonicalizeUrl(dirty)).toBe("https://example.com/hackathon?id=7");
  });

  it("treats the same page as one URL however it was shared", () => {
    const variants = [
      "https://Example.com/hackathon/",
      "http://www.example.com/hackathon?utm_campaign=x",
      "https://example.com/hackathon#agenda",
      "https://example.com/hackathon/?gclid=999",
    ];
    const canonical = variants.map(canonicalizeUrl);
    expect(new Set(canonical).size).toBe(1);
  });

  it("unwraps a facebook redirect to the real destination", () => {
    const wrapped =
      "https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2Fhackathon&h=AT0abc";
    expect(canonicalizeUrl(wrapped)).toBe("https://example.com/hackathon");
  });

  it("drops AMP variants", () => {
    expect(canonicalizeUrl("https://example.com/story/amp/")).toBe("https://example.com/story");
  });

  it("upgrades bare domains and rejects non-http schemes", () => {
    expect(canonicalizeUrl("example.com/hackathon")).toBe("https://example.com/hackathon");
    expect(canonicalizeUrl("javascript:alert(1)")).toBe("");
    expect(canonicalizeUrl("mailto:hi@example.com")).toBe("");
  });

  it("keeps meaningful query parameters", () => {
    expect(canonicalizeUrl("https://example.com/e?event=12&year=2027")).toBe(
      "https://example.com/e?event=12&year=2027",
    );
  });
});

describe("domains", () => {
  it("reads the registrable domain across multi-label suffixes", () => {
    expect(registrableDomain("https://news.bbc.co.uk/x")).toBe("bbc.co.uk");
    expect(registrableDomain("https://hackathon.com.ng/x")).toBe("hackathon.com.ng");
    expect(domainOf("https://www.Example.com/x")).toBe("example.com");
  });

  it("recognises social hosts so they can be held back from publishing", () => {
    expect(isSocialUrl("https://x.com/hackeral/status/1")).toBe(true);
    expect(isSocialUrl("https://www.linkedin.com/posts/1")).toBe(true);
    expect(isSocialUrl("https://lu.ma/abc")).toBe(false);
  });
});

describe("fingerprints", () => {
  it("gives the same fingerprint for the same page shared differently", () => {
    const a = candidateFingerprint("https://example.com/agri-hack", "Kano Agri Code");
    const b = candidateFingerprint("https://example.com/agri-hack/", "  kano agri code ");
    expect(a).toBe(b);
  });

  it("differs when the title is a different event on the same page", () => {
    const a = candidateFingerprint("https://example.com/events", "Kano Agri Code");
    const b = candidateFingerprint("https://example.com/events", "Lagos Build Weekend");
    expect(a).not.toBe(b);
  });

  it("changes the content fingerprint when the text changes", () => {
    const first = contentFingerprint("Applications close 12 March.");
    const second = contentFingerprint("Applications close 19 March.");
    expect(first).not.toBe(second);
  });
});

describe("text helpers", () => {
  it("normalises titles before comparing them", () => {
    expect(normalizeTitle("  KANO  Agri-Code!! ")).toBe("kano agri code");
  });

  it("scores near-identical descriptions as similar", () => {
    const a = "A 48-hour hackathon for payments and identity teams in Lagos";
    const b = "A 48 hour hackathon for payments and identity teams based in Lagos";
    expect(similarity(a, b)).toBeGreaterThan(0.7);
    expect(similarity(a, "A design competition for architecture students")).toBeLessThan(0.2);
  });

  it("slugifies for URLs", () => {
    expect(slugify("Kano Agri Code — 2027")).toBe("kano-agri-code-2027");
  });
});

describe("dates", () => {
  it("formats today in Lagos time", () => {
    expect(lagosToday(new Date("2026-12-02T23:30:00Z"))).toBe("2026-12-03");
    expect(lagosToday(new Date("2026-12-02T09:00:00Z"))).toBe("2026-12-02");
  });

  it("counts days between ISO dates", () => {
    expect(daysBetween("2026-12-02", "2026-12-12")).toBe(10);
    expect(daysBetween("2026-12-12", "2026-12-02")).toBe(-10);
    expect(Number.isNaN(daysBetween("nope", "2026-12-02"))).toBe(true);
  });

  it("adds days and validates ISO dates", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });

  it("coerces the date formats pages actually publish", () => {
    expect(coerceDate("12 March 2027")).toBe("2027-03-12");
    expect(coerceDate("2027-03-12T10:00:00+01:00")).toBe("2027-03-12");
    expect(coerceDate("not a date")).toBeNull();
    expect(coerceDate(null)).toBeNull();
  });
});
