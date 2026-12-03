import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  QUERY_VARIATIONS,
  planQueries,
  prefilter,
  selectQueries,
  withoutYears,
} from "../lib/engine/queries";

describe("query planning", () => {
  it("covers every category with every required phrasing", () => {
    const plan = planQueries();
    const categoryQueries = plan.filter((query) => CATEGORIES.some((category) => category.id === query.category));

    expect(categoryQueries).toHaveLength(CATEGORIES.length * QUERY_VARIATIONS.length);
    expect(CATEGORIES).toHaveLength(13);
    expect(QUERY_VARIATIONS).toHaveLength(8);

    for (const category of CATEGORIES) {
      const forCategory = plan.filter((query) => query.category === category.id);
      expect(forCategory).toHaveLength(8);
      expect(forCategory.map((query) => query.variation).sort()).toEqual(
        QUERY_VARIATIONS.map((variation) => variation.id).sort(),
      );
    }
  });

  it("asks for physical events by city, not only by country", () => {
    const plan = planQueries();
    const cityQueries = plan.filter((query) => query.category.startsWith("city-"));

    /* Eight cities, two phrasings each: this is the only way a venue in Kano or Enugu is
     * ever found, because those pages say "Kano", never "Nigeria". */
    expect(cityQueries).toHaveLength(16);
    expect(cityQueries.some((query) => /^lagos hackathon/i.test(query.query))).toBe(true);
    expect(cityQueries.some((query) => /^port harcourt /i.test(query.query))).toBe(true);
    for (const query of cityQueries) {
      expect(query.query).not.toMatch(/\b(19|20)\d{2}\b/);
    }
  });

  it("never pins a query to a year", () => {
    for (const query of planQueries()) {
      expect(query.query).not.toMatch(/\b(19|20)\d{2}\b/);
    }
    expect(withoutYears("hackathon Nigeria 2027 applications")).toBe("hackathon Nigeria applications");
  });

  it("produces queries a person would actually type", () => {
    const plan = planQueries(["nigeria-hackathons", "agricultural-innovation"]);
    const open = plan.find((query) => query.id === "nigeria-hackathons__applications-open");
    expect(open?.query).toBe("hackathon in Nigeria applications open");

    const agri = plan.find((query) => query.id === "agricultural-innovation__cash-prize");
    expect(agri?.query).toBe('agriculture innovation challenge in Nigeria "cash prize"');
  });

  it("puts pan-African and remote calls in their own wording", () => {
    const plan = planQueries(["africa-open", "remote-open"]);
    expect(plan.find((query) => query.id === "africa-open__announcement")?.query).toContain("open to Nigerians");
    expect(plan.find((query) => query.id === "remote-open__announcement")?.query).toContain("remote");
  });
});

describe("query rotation", () => {
  it("spreads a small budget across categories instead of repeating one", () => {
    const plan = planQueries();
    const first = selectQueries(plan, 6, 0);
    const second = selectQueries(plan, 6, first.nextCursor);

    expect(new Set(first.selected.map((query) => query.category)).size).toBe(6);
    const overlap = first.selected.filter((query) =>
      second.selected.some((other) => other.id === query.id),
    );
    expect(overlap).toHaveLength(0);
  });

  it("reaches every category, and a city, within six runs of six", () => {
    const plan = planQueries();
    let cursor = 0;
    const seen = new Set<string>();
    for (let run = 0; run < 6; run += 1) {
      const selection = selectQueries(plan, 6, cursor);
      cursor = selection.nextCursor;
      for (const query of selection.selected) seen.add(query.category);
    }
    for (const category of CATEGORIES) {
      expect(seen.has(category.id)).toBe(true);
    }
    /* Cities are interleaved, so a budget of six always spends some of it on one. */
    expect([...seen].some((id) => id.startsWith("city-"))).toBe(true);
  });

  it("wraps around rather than running out", () => {
    const plan = planQueries(["nigeria-hackathons"]);
    const selection = selectQueries(plan, 50, 0);
    expect(selection.selected).toHaveLength(plan.length);
    expect(selection.nextCursor).toBeGreaterThanOrEqual(0);
  });
});

describe("prefilter", () => {
  it("keeps a page that reads like an open call", () => {
    const verdict = prefilter("Lagos Build Weekend", "Applications open for the 48-hour hackathon", "nigeria-hackathons");
    expect(verdict.keep).toBe(true);
    expect(verdict.signal).toBeTruthy();
  });

  it("drops the things that are not competitions", () => {
    for (const [title, snippet] of [
      ["Free webinar on product management", "register for the webinar"],
      ["We are hiring a senior engineer", "salary competitive"],
      ["Online course: intro to data science", "certification included"],
    ] as const) {
      expect(prefilter(title, snippet, "nigeria-hackathons").keep).toBe(false);
    }
  });

  it("drops an off-topic page with no competition signal", () => {
    expect(prefilter("Our company blog", "notes from the team", "agricultural-innovation").keep).toBe(false);
  });

  it("drops empty results", () => {
    expect(prefilter("", "", "nigeria-hackathons").keep).toBe(false);
  });
});
