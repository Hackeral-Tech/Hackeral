import { z } from "zod";
import { aiConfigured, aiJson } from "./ai";

export const ingestedSchema = z.object({
  title: z.string().min(3).max(160),
  summary: z.string().max(500).default(""),
  city: z.string().min(2).max(80),
  state: z.string().max(80).default(""),
  format: z.enum(["in_person", "remote", "hybrid"]).default("in_person"),
  venue: z.string().max(160).default(""),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  prize: z.string().max(120).default(""),
  teamMin: z.number().int().min(1).max(20).default(1),
  teamMax: z.number().int().min(1).max(20).default(4),
  eligibility: z.string().max(400).default(""),
  applyUrl: z.string().url().optional(),
  organizerName: z.string().max(160).default(""),
  tracks: z.array(z.string().max(40)).max(6).default([]),
  confidence: z.number().min(0).max(1).default(0.6),
});

export type IngestedEvent = z.infer<typeof ingestedSchema>;

function textOf(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function directText(url: string) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "HackeralBot/1.0 (+https://hackeral.tech)" },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!res.ok) return "";
    const html = (await res.text()).slice(0, 400_000);
    return textOf(html).slice(0, 14_000);
  } catch {
    return "";
  }
}

async function firecrawlText(url: string) {
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) return "";
  try {
    const res = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true }),
      cache: "no-store",
    });
    if (!res.ok) return "";
    const json: any = await res.json();
    return String(json?.data?.markdown ?? "").slice(0, 14_000);
  } catch {
    return "";
  }
}

/** Fetch a page (direct, then Firecrawl for JS-heavy pages) and extract one event. */
export async function extractEventFromUrl(url: string): Promise<IngestedEvent | null> {
  if (!aiConfigured()) return null;

  const parsedUrl = new URL(url);
  if (!["http:", "https:"].includes(parsedUrl.protocol)) return null;

  let text = await directText(parsedUrl.toString());
  if (text.length < 400) text = await firecrawlText(parsedUrl.toString());
  if (text.length < 120) return null;

  return aiJson(
    `Extract ONE hackathon from a page. Return JSON only, with ISO dates (YYYY-MM-DD) and no invented facts. If a field is missing, use "" or the default. Fields: title, summary, city, state, format ("in_person"|"remote"|"hybrid"), venue, start, end, deadline, prize (as written), teamMin, teamMax, eligibility, applyUrl, organizerName, tracks (max 6), confidence (0-1). Today is ${new Date().toISOString().slice(0, 10)}.`,
    `URL: ${url}\n\n${text}`,
    ingestedSchema,
  );
}
