/* Discovery: find candidate URLs with an AI search API.
   Providers return pages; extraction still happens in lib/ingest.ts and a human approves.

   Discovery is deliberately year-agnostic. A query pinned to "2027" finds nothing today and
   misses calls already open for the current season. The year belongs to the directory filters,
   not to the finder: the finder asks one timeless question — what is open in Nigeria right now? */

export type Candidate = {
  url: string;
  title: string;
  snippet: string;
  provider: "exa" | "tavily" | "firecrawl" | "brave";
  publishedAt?: string | null;
  score?: number;
};

export type SweepCandidate = Candidate & { hits: number; queries: string[] };

const PROVIDERS = ["exa", "tavily", "firecrawl", "brave"] as const;

export function providerStatus() {
  return [
    { id: "exa", label: "Exa", on: Boolean(process.env.EXA_API_KEY) },
    { id: "tavily", label: "Tavily", on: Boolean(process.env.TAVILY_API_KEY) },
    { id: "firecrawl", label: "Firecrawl", on: Boolean(process.env.FIRECRAWL_API_KEY) },
    { id: "brave", label: "Brave Search", on: Boolean(process.env.BRAVE_API_KEY) },
  ];
}

export function discoveryConfigured() {
  return providerStatus().some((p) => p.on);
}

export function canonicalUrl(value: string) {
  try {
    const url = new URL(value);
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid"].forEach((key) =>
      url.searchParams.delete(key),
    );
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return value;
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function exa(query: string): Promise<Candidate[]> {
  const key = process.env.EXA_API_KEY;
  if (!key) return [];
  const res = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({ query, numResults: 10, contents: { text: { maxCharacters: 900 } } }),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const json: any = await res.json();
  return (json.results ?? []).map((r: any) => ({
    url: canonicalUrl(r.url),
    title: r.title ?? "",
    snippet: r.text ?? "",
    provider: "exa" as const,
    publishedAt: r.publishedDate ?? null,
  }));
}

async function tavily(query: string): Promise<Candidate[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return [];
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ api_key: key, query, max_results: 10, search_depth: "basic" }),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const json: any = await res.json();
  return (json.results ?? []).map((r: any) => ({
    url: canonicalUrl(r.url),
    title: r.title ?? "",
    snippet: r.content ?? "",
    provider: "tavily" as const,
    publishedAt: r.published_date ?? null,
  }));
}

async function firecrawl(query: string): Promise<Candidate[]> {
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) return [];
  const res = await fetch("https://api.firecrawl.dev/v1/search", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, limit: 10 }),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const json: any = await res.json();
  const list = json.data?.web ?? json.data ?? json.web ?? [];
  return (Array.isArray(list) ? list : []).map((r: any) => ({
    url: canonicalUrl(r.url),
    title: r.title ?? "",
    snippet: r.description ?? r.snippet ?? r.content ?? "",
    provider: "firecrawl" as const,
    publishedAt: r.publishedAt ?? r.published_at ?? null,
  }));
}

async function brave(query: string): Promise<Candidate[]> {
  const key = process.env.BRAVE_API_KEY;
  if (!key) return [];
  const res = await fetch(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=10`,
    {
      headers: { accept: "application/json", "x-subscription-token": key },
      cache: "no-store",
    },
  );
  if (!res.ok) return [];
  const json: any = await res.json();
  return (json.web?.results ?? []).map((r: any) => ({
    url: canonicalUrl(r.url),
    title: r.title ?? "",
    snippet: r.description ?? "",
    provider: "brave" as const,
    publishedAt: r.age ?? null,
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const runners = { exa, tavily, firecrawl, brave };

/* Discovery asks "what is open", not "what happens in 2027". Strip any year that slips into a
   query so a saved search cannot quietly narrow the sweep to an empty season. */
const YEAR = /\b(?:19|20)\d{2}\b/g;

export function withoutYears(query: string) {
  return query.replace(YEAR, " ").replace(/\s+/g, " ").trim();
}

export const BASE_QUERY = "Nigeria hackathon applications open";

export type PlannedQuery = {
  id: string;
  label: string;
  query: string;
  group: "core" | "deadline" | "city" | "platform";
};

const CITIES = ["Lagos", "Abuja", "Kano", "Port Harcourt", "Ibadan", "Enugu", "Remote"];

const PLATFORMS = [
  { id: "luma", label: "Luma", query: "site:lu.ma hackathon Nigeria" },
  { id: "eventbrite", label: "Eventbrite", query: "site:eventbrite.com hackathon Nigeria" },
  { id: "devpost", label: "Devpost", query: "site:devpost.com Nigeria hackathon" },
  { id: "devfolio", label: "Devfolio", query: "site:devfolio.co Nigeria hackathon" },
  { id: "gdg", label: "GDG", query: "site:gdg.community.dev Lagos hackathon" },
];

/** The sweep: a core query, the deadline phrasing and per-city / per-platform variants.
 *  All of them are timeless; the week, month and year are applied at display time. */
export function plannedQueries(): PlannedQuery[] {
  const planned: PlannedQuery[] = [
    { id: "core", label: "Anywhere in Nigeria", query: BASE_QUERY, group: "core" },
    { id: "deadline", label: "Closing soon", query: 'hackathon Nigeria "applications close"', group: "deadline" },
  ];
  for (const city of CITIES) {
    planned.push({
      id: `city-${city.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      label: city,
      query: `hackathon ${city} applications open`,
      group: "city",
    });
  }
  for (const platform of PLATFORMS) {
    planned.push({ id: `site-${platform.id}`, label: platform.label, query: platform.query, group: "platform" });
  }
  return planned;
}

const AUTHORITY: Record<string, number> = {
  "lu.ma": 0.4,
  "luma.com": 0.4,
  "eventbrite.com": 0.35,
  "devpost.com": 0.35,
  "devfolio.co": 0.35,
  "mlh.io": 0.3,
  "unstop.com": 0.3,
  "gdg.community.dev": 0.3,
  "developers.google.com": 0.25,
  "techcabal.com": 0.2,
  "techpoint.africa": 0.2,
  "x.com": 0.05,
  "twitter.com": 0.05,
  "instagram.com": 0.05,
  "linkedin.com": 0.05,
  "facebook.com": 0.05,
};

function authority(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const match = Object.keys(AUTHORITY).find((d) => host === d || host.endsWith(`.${d}`));
    return match ? AUTHORITY[match] : 0.1;
  } catch {
    return 0;
  }
}

/** Ask every configured provider one query and merge by canonical URL. */
async function collect(query: string): Promise<Array<Candidate & { hits: number }>> {
  const enabled = PROVIDERS.filter((p) => providerStatus().find((s) => s.id === p)?.on);
  if (!enabled.length) return [];

  const results = await Promise.allSettled(enabled.map((p) => runners[p](query)));
  const byUrl = new Map<string, Candidate & { hits: number }>();

  for (const settled of results) {
    if (settled.status !== "fulfilled") continue;
    for (const candidate of settled.value) {
      if (!candidate.url || !candidate.url.startsWith("http")) continue;
      const found = byUrl.get(candidate.url);
      if (found) found.hits += 1;
      else byUrl.set(candidate.url, { ...candidate, hits: 1 });
    }
  }

  return [...byUrl.values()];
}

function rank(candidates: Array<Candidate & { hits: number }>) {
  return candidates
    .map((c) => {
      const text = `${c.title} ${c.snippet}`.toLowerCase();
      const keyword = text.includes("hackathon") || text.includes("hack") ? 0.12 : 0;
      return { ...c, score: Math.min(1, authority(c.url) + keyword + (c.hits - 1) * 0.05) };
    })
    .sort((a, b) => b.score - a.score);
}

export async function discover(query: string): Promise<Candidate[]> {
  const clean = withoutYears(query);
  if (clean.length < 3) return [];
  return rank(await collect(clean)).slice(0, 30);
}

/** Run several timeless queries in one pass, merge, and remember which query found what.
 *  This is what "find every open hackathon, map it, filter later" looks like in code. */
export async function discoverMany(queries: string[], maxQueries = 6): Promise<SweepCandidate[]> {
  const picked = [...new Set(queries.map(withoutYears).filter((q) => q.length >= 3))].slice(0, maxQueries);
  if (!picked.length) return [];

  const batches = await Promise.allSettled(picked.map((q) => collect(q)));
  const byUrl = new Map<string, SweepCandidate>();

  batches.forEach((batch, index) => {
    if (batch.status !== "fulfilled") return;
    const query = picked[index];
    for (const candidate of batch.value) {
      const found = byUrl.get(candidate.url);
      if (found) {
        found.hits += 1;
        if (!found.queries.includes(query)) found.queries.push(query);
        if (!found.snippet && candidate.snippet) found.snippet = candidate.snippet;
      } else {
        byUrl.set(candidate.url, { ...candidate, hits: 1, queries: [query] });
      }
    }
  });

  return rank([...byUrl.values()]).slice(0, 60) as SweepCandidate[];
}
