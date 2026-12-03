/* Discovery providers.
 *
 * A provider answers one question: "which pages might announce this?". It returns raw
 * results and this engine decides what they mean. Exa is the initial provider; the
 * interface is deliberately small so Tavily, Brave or Firecrawl can be added without
 * touching the pipeline. */

export type RawResult = {
  url: string;
  title: string;
  text: string;
  publishedAt: string | null;
  imageUrl: string | null;
  links: string[];
  provider: string;
  query: string;
};

export type SearchOutcome = {
  results: RawResult[];
  /** Provider-reported cost, when the provider reports one. */
  costDollars: number | null;
  requestId: string | null;
  error: string | null;
};

export type DiscoveryProvider = {
  id: string;
  label: string;
  configured: () => boolean;
  search: (query: string, opts?: { numResults?: number; signal?: AbortSignal }) => Promise<SearchOutcome>;
};

/** Exa's documented response, narrowed to the fields we use. */
type ExaResult = {
  url?: string;
  title?: string;
  publishedDate?: string | null;
  text?: string;
  image?: string;
  favicon?: string;
};

type ExaResponse = {
  results?: ExaResult[];
  requestId?: string;
  costDollars?: { total?: number } | number;
  error?: string;
  message?: string;
};

export const exaProvider: DiscoveryProvider = {
  id: "exa",
  label: "Exa",
  configured: () => Boolean(process.env.EXA_API_KEY),

  async search(query, opts = {}) {
    const key = process.env.EXA_API_KEY;
    if (!key) return { results: [], costDollars: null, requestId: null, error: "EXA_API_KEY is not set" };

    /* Ask for pages published recently. Without this the index keeps returning calls that
     * closed months ago: we pay to fetch them, pay a model call to read them, and then
     * reject them on the deadline. Eight months is long enough to catch a season that is
     * still open and short enough to skip last year's round. */
    const recencyDays = Number(process.env.EXA_RECENCY_DAYS ?? 240) || 240;
    const since = new Date(Date.now() - recencyDays * 86_400_000).toISOString();

    try {
      const response = await fetch("https://api.exa.ai/search", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key },
        cache: "no-store",
        signal: opts.signal,
        body: JSON.stringify({
          query,
          numResults: opts.numResults ?? 10,
          type: "auto",
          startPublishedDate: since,
          // Page content comes back with the result, so we do not pay for a second fetch
          // just to find out whether a URL is relevant.
          contents: { text: { maxCharacters: 2_500 }, imageLinks: 2, livecrawl: "fallback" },
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        return {
          results: [],
          costDollars: null,
          requestId: null,
          error: `Exa HTTP ${response.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`,
        };
      }

      const payload = (await response.json()) as ExaResponse;
      if (payload.error) {
        return { results: [], costDollars: null, requestId: payload.requestId ?? null, error: payload.error };
      }

      const results: RawResult[] = (payload.results ?? [])
        .filter((item): item is ExaResult & { url: string } => typeof item.url === "string")
        .map((item) => ({
          url: item.url,
          title: (item.title ?? "").replace(/\s+/g, " ").trim(),
          text: (item.text ?? "").replace(/\s+/g, " ").trim().slice(0, 8_000),
          publishedAt: item.publishedDate ?? null,
          imageUrl: item.image ?? null,
          links: [],
          provider: "exa",
          query,
        }));

      const cost =
        typeof payload.costDollars === "number"
          ? payload.costDollars
          : typeof payload.costDollars === "object" && payload.costDollars
            ? payload.costDollars.total ?? null
            : null;

      return { results, costDollars: cost, requestId: payload.requestId ?? null, error: null };
    } catch (error) {
      return {
        results: [],
        costDollars: null,
        requestId: null,
        error: error instanceof Error ? error.message : "Exa request failed",
      };
    }
  },
};

/** Providers that are registered but not first choice. Order is the fallback order. */
export const PROVIDERS: DiscoveryProvider[] = [exaProvider];

export function configuredProviders(): DiscoveryProvider[] {
  return PROVIDERS.filter((provider) => provider.configured());
}

export function providerStatus() {
  return PROVIDERS.map((provider) => ({
    id: provider.id,
    label: provider.label,
    on: provider.configured(),
  }));
}

/** Query every configured provider and merge on canonical URL. Kept provider-agnostic. */
export async function searchAll(
  query: string,
  opts: { numResults?: number; signal?: AbortSignal } = {},
): Promise<{ results: RawResult[]; costDollars: number; errors: string[] }> {
  const enabled = configuredProviders();
  if (!enabled.length) return { results: [], costDollars: 0, errors: ["no discovery provider is configured"] };

  const settled = await Promise.allSettled(enabled.map((provider) => provider.search(query, opts)));
  const results: RawResult[] = [];
  const errors: string[] = [];
  let costDollars = 0;

  settled.forEach((outcome, index) => {
    if (outcome.status === "rejected") {
      errors.push(`${enabled[index].id}: ${outcome.reason instanceof Error ? outcome.reason.message : "failed"}`);
      return;
    }
    if (outcome.value.error) errors.push(`${enabled[index].id}: ${outcome.value.error}`);
    if (typeof outcome.value.costDollars === "number") costDollars += outcome.value.costDollars;
    results.push(...outcome.value.results);
  });

  return { results, costDollars, errors };
}
