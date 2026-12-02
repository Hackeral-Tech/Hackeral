/* Discovery: find candidate URLs with an AI search API.
   Providers return pages; extraction still happens in lib/ingest.ts and a human approves. */

export type Candidate = {
  url: string;
  title: string;
  snippet: string;
  provider: "exa" | "tavily" | "firecrawl" | "brave";
  publishedAt?: string | null;
};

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

export async function discover(query: string): Promise<Candidate[]> {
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

  return [...byUrl.values()]
    .map((c) => {
      const text = `${c.title} ${c.snippet}`.toLowerCase();
      const keyword = text.includes("hackathon") || text.includes("hack") ? 0.12 : 0;
      return { ...c, score: Math.min(1, authority(c.url) + keyword + (c.hits - 1) * 0.05) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
}
