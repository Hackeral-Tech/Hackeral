/* What the engine asks the web, and how it decides a page is even worth an AI call.
 *
 * Two rules inherited from the existing discovery work, both worth keeping:
 *   1. Queries are timeless. No year, no month, no "this weekend" — those are display
 *      filters, and a query pinned to 2027 finds nothing today.
 *   2. One query is not a sweep. Each category gets several phrasings, because the pages
 *      that announce a deadline rarely use the same words as the pages that announce a
 *      winner. */

import type { OpportunityType } from "./types";
import { normalizeTitle } from "./url";

export type CategoryDef = {
  id: string;
  name: string;
  /** The noun phrase that goes into a query. */
  subject: string;
  type: OpportunityType;
  /** Where the call is: Nigerian soil, pan-African, or online. */
  scope: "nigeria" | "africa" | "remote";
  /** Words that suggest a page belongs to this category. */
  keywords: string[];
  subcategories: string[];
  defaultTracks: string[];
};

export const CATEGORIES: CategoryDef[] = [
  {
    id: "nigeria-hackathons",
    name: "Nigerian hackathons",
    subject: "hackathon",
    type: "hackathon",
    scope: "nigeria",
    keywords: ["hackathon", "hack weekend", "buildathon", "codefest", "hack day", "hacknight"],
    subcategories: ["Fintech", "Health", "Energy", "Civic", "Education", "Open data"],
    defaultTracks: ["Fintech", "Health", "Energy", "Civic tech"],
  },
  {
    id: "ai-competitions",
    name: "AI competitions",
    subject: "AI competition",
    type: "ai_competition",
    scope: "nigeria",
    keywords: ["artificial intelligence", "machine learning", " ai ", "llm", "data science", "deep learning"],
    subcategories: ["Machine learning", "NLP", "Computer vision", "Data science"],
    defaultTracks: ["AI", "Machine learning", "Data"],
  },
  {
    id: "robotics-challenges",
    name: "Robotics challenges",
    subject: "robotics challenge",
    type: "robotics_challenge",
    scope: "nigeria",
    keywords: ["robotics", "robot", "drone", "autonomous", "embedded"],
    subcategories: ["Robotics", "Drones", "Embedded systems"],
    defaultTracks: ["Robotics", "Hardware", "Embedded"],
  },
  {
    id: "engineering-innovation",
    name: "Engineering innovation",
    subject: "engineering innovation competition",
    type: "engineering_challenge",
    scope: "nigeria",
    keywords: ["engineering", "hardware", "prototype", "design sprint", "maker"],
    subcategories: ["Hardware", "Civil", "Mechanical", "Electrical"],
    defaultTracks: ["Engineering", "Hardware", "Prototyping"],
  },
  {
    id: "startup-pitch",
    name: "Startup pitch competitions",
    subject: "startup pitch competition",
    type: "pitch_competition",
    scope: "nigeria",
    keywords: ["pitch", "startup competition", "accelerator", "demo day", "venture"],
    subcategories: ["Pre-seed", "Seed", "Growth", "Student founders"],
    defaultTracks: ["Startups", "Pitch", "Venture"],
  },
  {
    id: "university-innovation",
    name: "University innovation challenges",
    subject: "university innovation challenge",
    type: "innovation_challenge",
    scope: "nigeria",
    keywords: ["university", "students", "campus", "polytechnic", "innovation challenge"],
    subcategories: ["Students", "Campus", "Research to market"],
    defaultTracks: ["Students", "Campus", "Innovation"],
  },
  {
    id: "research-competitions",
    name: "Research competitions",
    subject: "research competition",
    type: "research_competition",
    scope: "nigeria",
    keywords: ["research", "paper", "thesis", "grant", "symposium"],
    subcategories: ["Applied research", "Health research", "Engineering research"],
    defaultTracks: ["Research", "Academia"],
  },
  {
    id: "web3-hackathons",
    name: "Web3 hackathons",
    subject: "web3 hackathon",
    type: "web3_hackathon",
    scope: "nigeria",
    keywords: ["web3", "blockchain", "crypto", "solana", "ethereum", "defi"],
    subcategories: ["DeFi", "Infrastructure", "Payments", "Identity"],
    defaultTracks: ["Web3", "Blockchain", "Payments"],
  },
  {
    id: "agricultural-innovation",
    name: "Agricultural innovation",
    subject: "agriculture innovation challenge",
    type: "agriculture_challenge",
    scope: "nigeria",
    keywords: ["agriculture", "agritech", "farm", "agro", "food security"],
    subcategories: ["Agritech", "Food security", "Logistics"],
    defaultTracks: ["Agriculture", "Agritech", "Logistics"],
  },
  {
    id: "design-competitions",
    name: "Design competitions",
    subject: "design competition",
    type: "design_competition",
    scope: "nigeria",
    keywords: ["design", "ui", "ux", "graphic", "product design", "architect"],
    subcategories: ["Product design", "Graphics", "Architecture"],
    defaultTracks: ["Design", "Product", "Branding"],
  },
  {
    id: "social-impact",
    name: "Social impact competitions",
    subject: "social impact competition",
    type: "social_impact",
    scope: "nigeria",
    keywords: ["social impact", "sdg", "development", "community", "inclusion"],
    subcategories: ["SDGs", "Community", "Inclusion", "Climate"],
    defaultTracks: ["Social impact", "Climate", "Community"],
  },
  {
    id: "africa-open",
    name: "African competitions open to Nigerians",
    subject: "innovation challenge",
    type: "innovation_challenge",
    scope: "africa",
    keywords: ["africa", "african", "pan-african", "nigeria eligible"],
    subcategories: ["Pan-African", "Regional"],
    defaultTracks: ["Africa", "Innovation"],
  },
  {
    id: "remote-open",
    name: "Remote competitions open to Nigerians",
    subject: "global hackathon",
    type: "hackathon",
    scope: "remote",
    keywords: ["remote", "online", "virtual", "worldwide", "global"],
    subcategories: ["Remote", "Global"],
    defaultTracks: ["Remote", "Global"],
  },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));

const GEO: Record<CategoryDef["scope"], string> = {
  nigeria: "in Nigeria",
  africa: "in Africa open to Nigerians",
  remote: "remote open to Nigerians",
};

/** The eight phrasings the brief asks for. The tail is appended after the category and
 *  the place, so "hackathon in Nigeria applications open" reads like a sentence. */
export const QUERY_VARIATIONS = [
  { id: "announcement", tail: "announcement" },
  { id: "applications-open", tail: "applications open" },
  { id: "call-for-applications", tail: `"call for applications"` },
  { id: "registration", tail: "registration" },
  { id: "cash-prize", tail: `"cash prize"` },
  { id: "innovation-challenge", tail: "innovation challenge" },
  { id: "winners-prizes", tail: "winners prizes" },
  { id: "application-deadline", tail: `"application deadline"` },
] as const;

export type PlannedQuery = {
  id: string;
  category: string;
  variation: string;
  query: string;
};

const YEAR = /\b(?:19|20)\d{2}\b/g;

/** Strip a year somebody typed into a saved query. */
export function withoutYears(query: string): string {
  return query.replace(YEAR, " ").replace(/\s+/g, " ").trim();
}

export function buildQuery(category: CategoryDef, variationId: string): string {
  const variation = QUERY_VARIATIONS.find((candidate) => candidate.id === variationId);
  if (!variation) return "";
  const geo = GEO[category.scope];
  return withoutYears(`${category.subject} ${geo} ${variation.tail}`);
}

/** Cities with real hackathon scenes. A physical event is announced by its city, not by
 *  "Nigeria", so these queries are how the directory finds anything you can attend. */
export const CITIES = [
  "Lagos", "Abuja", "Kano", "Port Harcourt", "Ibadan", "Enugu", "Kaduna", "Benin City",
];

const CITY_VARIATIONS = [
  { id: "applications-open", tail: "hackathon applications open" },
  { id: "call-for-applications", tail: "innovation challenge call for applications" },
] as const;

/** `Lagos` -> `lagos`, `Port Harcourt` -> `port-harcourt` */
const citySlug = (city: string) => city.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/**
 * Every query the engine knows how to ask: the 13 categories × 8 phrasings, plus one
 * city-anchored pair per city. Without the city queries the finder only ever hears about
 * global online competitions that happen to accept Nigerians.
 */
export function planQueries(categoryIds?: string[]): PlannedQuery[] {
  const wanted = categoryIds?.length
    ? CATEGORIES.filter((category) => categoryIds.includes(category.id))
    : CATEGORIES;
  const plan: PlannedQuery[] = [];
  for (const category of wanted) {
    for (const variation of QUERY_VARIATIONS) {
      plan.push({
        id: `${category.id}__${variation.id}`,
        category: category.id,
        variation: variation.id,
        query: buildQuery(category, variation.id),
      });
    }
  }
  for (const city of CITIES) {
    for (const variation of CITY_VARIATIONS) {
      plan.push({
        id: `city-${citySlug(city)}__${variation.id}`,
        category: `city-${citySlug(city)}`,
        variation: variation.id,
        query: withoutYears(`${city} ${variation.tail}`),
      });
    }
  }
  return plan;
}

/**
 * Pick the next `limit` queries, rotating across categories before repeating a category.
 * The cursor is persisted between runs, so a six-query budget still covers all thirteen
 * categories over a day instead of hammering the first three forever.
 */
export function selectQueries(plan: PlannedQuery[], limit: number, cursor = 0): {
  selected: PlannedQuery[];
  nextCursor: number;
} {
  if (!plan.length || limit <= 0) return { selected: [], nextCursor: cursor };

  const byCategory = new Map<string, PlannedQuery[]>();
  for (const query of plan) {
    const bucket = byCategory.get(query.category);
    if (bucket) bucket.push(query);
    else byCategory.set(query.category, [query]);
  }

  /* City queries are interleaved rather than appended: at the end of the list a six-query
   * budget would never reach them, and physical events live behind city names. One city
   * query for every two category queries. */
  const allIds = [...byCategory.keys()];
  const cityIds = allIds.filter((id) => id.startsWith("city-"));
  const subjectIds = allIds.filter((id) => !id.startsWith("city-"));
  const categoryOrder: string[] = [];
  let cityIndex = 0;
  let subjectIndex = 0;
  while (cityIndex < cityIds.length || subjectIndex < subjectIds.length) {
    for (let taken = 0; taken < 2 && subjectIndex < subjectIds.length; taken += 1) {
      categoryOrder.push(subjectIds[subjectIndex]);
      subjectIndex += 1;
    }
    if (cityIndex < cityIds.length) {
      categoryOrder.push(cityIds[cityIndex]);
      cityIndex += 1;
    }
  }

  const perCategory = Math.max(
    ...categoryOrder.map((id) => byCategory.get(id)?.length ?? 0),
  );
  const flattened: PlannedQuery[] = [];
  for (let variationIndex = 0; variationIndex < perCategory; variationIndex += 1) {
    for (const categoryId of categoryOrder) {
      const bucket = byCategory.get(categoryId)!;
      if (bucket[variationIndex]) flattened.push(bucket[variationIndex]);
    }
  }

  const start = ((cursor % flattened.length) + flattened.length) % flattened.length;
  const selected: PlannedQuery[] = [];
  for (let i = 0; i < Math.min(limit, flattened.length); i += 1) {
    selected.push(flattened[(start + i) % flattened.length]);
  }
  return { selected, nextCursor: (start + selected.length) % flattened.length };
}

/* ----------------------------------------------------- cheap pre-filtering ---- */

/** Pages that can never be a competitive opportunity, checked before we pay for a fetch
 *  or an AI call. Deliberately blunt: a false positive here only costs one fetch, because
 *  the relevance module gets the final say. */
const NON_COMPETITIVE = [
  /\bwebinar\b/, /\bpodcast\b/, /\bjob (?:opening|vacancy|advert)\b/, /\bhiring\b/,
  /\bsalary\b/, /\bcourse\b/, /\bcertification\b/, /\btraining (?:programme|program)\b/,
  /\bbootcamp\b/, /\bonline class\b/, /\bsubscribe\b/, /\bnewsletter\b/,
];

const COMPETITIVE_SIGNALS = [
  "hackathon", "hack", "challenge", "competition", "contest", "pitch", "prize",
  "award", "grant", "winner", "apply", "applications", "shortlist", "judge", "demo day",
];

export type PrefilterResult = {
  keep: boolean;
  /** Which signal justified keeping it (for the log). */
  signal: string | null;
  reason: string | null;
};

export function prefilter(title: string, snippet: string, categoryId?: string): PrefilterResult {
  const text = normalizeTitle(`${title} ${snippet}`);
  if (text.length < 8) return { keep: false, signal: null, reason: "empty result" };

  for (const pattern of NON_COMPETITIVE) {
    if (pattern.test(text)) return { keep: false, signal: null, reason: `not competitive (${pattern.source})` };
  }

  const category = categoryId ? CATEGORY_BY_ID.get(categoryId) : undefined;
  const categoryHit = category?.keywords.find((keyword) => text.includes(normalizeTitle(keyword)));
  const globalHit = COMPETITIVE_SIGNALS.find((signal) => text.includes(normalizeTitle(signal)));

  if (category && !categoryHit && !globalHit) {
    return { keep: false, signal: null, reason: `no ${category.name.toLowerCase()} signal` };
  }
  if (!categoryHit && !globalHit) {
    return { keep: false, signal: null, reason: "no competition signal" };
  }

  return { keep: true, signal: categoryHit ?? globalHit ?? null, reason: null };
}
