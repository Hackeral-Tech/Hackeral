import { z } from "zod";
import { aiConfigured, aiJson } from "./ai";
import { listEvents, searchEvents } from "./db";

const filterSchema = z.object({
  q: z.string().max(120).optional(),
  city: z.string().max(60).optional(),
  track: z.string().max(60).optional(),
  format: z.enum(["in_person", "remote", "hybrid"]).optional(),
  year: z.number().int().min(2000).max(2100).optional(),
  openOnly: z.boolean().optional(),
});

export type SearchFilters = z.infer<typeof filterSchema>;

const STOP = new Set([
  "hackathon", "hackathons", "event", "events", "in", "near", "at", "the", "a", "an", "for", "me",
  "show", "find", "open", "now", "this", "weekend", "month", "year", "next", "free", "any", "all",
  "with", "and",
]);

export function fallbackParse(query: string, cities: string[], tracks: string[]): SearchFilters {
  const lower = query.toLowerCase();
  const city = cities.find((c) => lower.includes(c.toLowerCase()));
  const track = tracks.find((t) => lower.includes(t.toLowerCase()));
  const format = /remote|online|virtual/.test(lower)
    ? "remote"
    : /in[\s-]?person|onsite|on-site/.test(lower)
      ? "in_person"
      : /hybrid/.test(lower)
        ? "hybrid"
        : undefined;

  /* A year is a filter, not a search term. "2027" narrows the directory; it does not
     change what we fetch from the web. */
  const thisYear = new Date().getFullYear();
  const explicitYear = lower.match(/\b(20\d{2})\b/);
  const year = explicitYear
    ? Number(explicitYear[1])
    : /\bnext year\b/.test(lower)
      ? thisYear + 1
      : /\bthis year\b/.test(lower)
        ? thisYear
        : undefined;

  const words = lower
    .replace(/\b(20\d{2})\b/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w) && w !== city?.toLowerCase() && w !== track?.toLowerCase());

  return {
    q: words.length ? words.join(" ") : undefined,
    city,
    track,
    format,
    year,
    openOnly: true,
  };
}

export async function parseSearch(query: string): Promise<SearchFilters> {
  const events = await listEvents();
  const cities = [...new Set(events.map((e) => e.city))];
  const tracks = [...new Set(events.flatMap((e) => e.tracks))];

  const fallback = fallbackParse(query, cities, tracks);
  if (!aiConfigured()) return fallback;

  const ai = await aiJson(
    `You convert a hackathon search into JSON filters. Return only: {"q": string|null, "city": string|null, "track": string|null, "format": "in_person"|"remote"|"hybrid"|null, "year": number|null, "openOnly": boolean}. Use only the cities and tracks provided. q is the remaining free text, short. year is the calendar year the builder asked for (null if they did not name one); never move a year into q. Today is ${new Date().toISOString().slice(0, 10)}.`,
    JSON.stringify({ query, cities, tracks }),
    filterSchema,
  );

  if (!ai) return fallback;
  return {
    q: ai.q ?? undefined,
    city: ai.city ?? undefined,
    track: ai.track ?? undefined,
    format: ai.format ?? undefined,
    year: ai.year ?? fallback.year,
    openOnly: ai.openOnly ?? true,
  };
}

export async function runSearch(query: string) {
  const filters = await parseSearch(query);
  const results = await searchEvents({
    q: filters.q,
    city: filters.city,
    track: filters.track,
    format: filters.format,
    year: filters.year,
  });
  return { filters, results, ai: aiConfigured() };
}
