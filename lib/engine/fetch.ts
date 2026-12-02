/* Retrieving a page, safely.
 *
 * Discovered pages are hostile input: they can point at internal addresses (SSRF), return
 * 200 MB of junk, or contain text addressed to the model reading them. This module is the
 * only place the engine talks to the open web, so all three concerns are handled here. */

import { domainOf, isHttpUrl, registrableDomain } from "./url";

export const USER_AGENT = "HackeralBot/1.0 (+https://hackeral.tech/bot)";

const MAX_HTML_BYTES = 900_000;
const MAX_TEXT_CHARS = 16_000;
const DEFAULT_TIMEOUT_MS = 12_000;

export type FetchedPage = {
  ok: boolean;
  requestedUrl: string;
  finalUrl: string;
  status: number | null;
  contentType: string | null;
  title: string;
  description: string;
  text: string;
  imageUrl: string | null;
  links: string[];
  /** True when the request left the domain it started on. */
  redirectsOffDomain: boolean;
  error: string | null;
  fetchedAt: string;
};

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\./,
  /^10\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^\[?::1\]?$/,
  /\.local$/i,
  /\.internal$/i,
  /^metadata\./i,
];

/** Refuse anything that is not a public http(s) destination. */
export function isSafeToFetch(raw: string): { ok: boolean; reason?: string } {
  if (!isHttpUrl(raw)) return { ok: false, reason: "not an http(s) URL" };
  let host: string;
  try {
    host = new URL(raw).hostname.toLowerCase();
  } catch {
    return { ok: false, reason: "unparseable URL" };
  }
  if (!host || !host.includes(".")) return { ok: false, reason: "no public host" };
  if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
    return { ok: false, reason: "private address" };
  }
  return { ok: true };
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", copy: "©", reg: "®",
  trade: "™", euro: "€", pound: "£", middot: "·", bull: "•", times: "×", deg: "°",
};

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[String(name).toLowerCase()] ?? match);
}

function safeCodePoint(code: number): string {
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
}

/** HTML -> the words a reader would see. Scripts, styles and comments never survive,
 *  which also removes the easiest hiding place for injected instructions. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|template|iframe|object)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, "")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

function firstMatch(html: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      const value = decodeEntities(match[1]).trim();
      if (value) return value;
    }
  }
  return null;
}

export function extractFromHtml(html: string, baseUrl: string) {
  const title =
    firstMatch(html, [
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i,
      /<title[^>]*>([\s\S]*?)<\/title>/i,
      /<h1[^>]*>([\s\S]*?)<\/h1>/i,
    ]) ?? "";

  const description =
    firstMatch(html, [
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["']/i,
    ]) ?? "";

  const imageUrl = firstMatch(html, [
    /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
  ]);

  const links: string[] = [];
  const seen = new Set<string>();
  const anchor = /<a\b[^>]*href=["']([^"'#][^"']*)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = anchor.exec(html)) && links.length < 120) {
    const raw = decodeEntities(match[1]).trim();
    if (!raw || /^(javascript|mailto|tel|data):/i.test(raw)) continue;
    try {
      const absolute = new URL(raw, baseUrl).toString();
      if (!isHttpUrl(absolute) || seen.has(absolute)) continue;
      seen.add(absolute);
      links.push(absolute);
    } catch {
      /* a broken href on a page is not our problem */
    }
  }

  return {
    title: title.replace(/\s+/g, " ").slice(0, 300),
    description: description.replace(/\s+/g, " ").slice(0, 600),
    imageUrl: imageUrl && isHttpUrl(imageUrl) ? imageUrl : null,
    links,
  };
}

function absoluteImage(imageUrl: string | null, baseUrl: string): string | null {
  if (!imageUrl) return null;
  try {
    return new URL(imageUrl, baseUrl).toString();
  } catch {
    return null;
  }
}

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let received = 0;
  let out = "";
  while (received < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    out += decoder.decode(value, { stream: true });
  }
  try {
    await reader.cancel();
  } catch {
    /* already closed */
  }
  return out;
}

export type FetchOptions = {
  timeoutMs?: number;
  method?: "GET" | "HEAD";
  /** Accept a page whose body we do not need (link checks). */
  headOnly?: boolean;
};

/**
 * Fetch one page. Never throws: every failure is a described result, because the
 * verification modules need to distinguish "unreachable" from "404" from "a PDF".
 */
export async function fetchPage(rawUrl: string, options: FetchOptions = {}): Promise<FetchedPage> {
  const requestedUrl = rawUrl;
  const fetchedAt = new Date().toISOString();
  const base: FetchedPage = {
    ok: false, requestedUrl, finalUrl: rawUrl, status: null, contentType: null,
    title: "", description: "", text: "", imageUrl: null, links: [],
    redirectsOffDomain: false, error: null, fetchedAt,
  };

  const safety = isSafeToFetch(rawUrl);
  if (!safety.ok) return { ...base, error: `refused: ${safety.reason}` };

  const method = options.headOnly ? "HEAD" : options.method ?? "GET";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(rawUrl, {
      method,
      redirect: "follow",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-NG,en;q=0.9",
      },
    });
  } catch (error) {
    clearTimeout(timer);
    const message = error instanceof Error ? error.message : "network error";
    return { ...base, error: controller.signal.aborted ? "timeout" : message };
  }
  clearTimeout(timer);

  const contentType = response.headers.get("content-type");
  const finalUrl = response.url || rawUrl;
  const redirectsOffDomain =
    Boolean(domainOf(requestedUrl)) &&
    registrableDomain(requestedUrl) !== registrableDomain(finalUrl);

  const result: FetchedPage = {
    ...base,
    ok: response.ok,
    finalUrl,
    status: response.status,
    contentType,
    redirectsOffDomain,
  };

  if (!response.ok) return { ...result, error: `HTTP ${response.status}` };
  if (method === "HEAD") return result;

  const type = (contentType ?? "").toLowerCase();
  const isText = type.includes("html") || type.includes("text/") || type.includes("xml") || type === "";
  if (!isText) {
    return { ...result, ok: false, error: `not a readable page (${contentType ?? "unknown type"})` };
  }

  let html = "";
  try {
    // Streaming keeps a runaway page from filling memory; a response without a body
    // stream (some proxies, and every test double) is read whole and then capped.
    html = response.body
      ? await readCapped(response, MAX_HTML_BYTES)
      : (await response.text()).slice(0, MAX_HTML_BYTES);
  } catch {
    return { ...result, ok: false, error: "could not read the response body" };
  }

  const parsed = extractFromHtml(html, finalUrl);

  return {
    ...result,
    title: parsed.title,
    description: parsed.description,
    text: htmlToText(html).slice(0, MAX_TEXT_CHARS),
    imageUrl: absoluteImage(parsed.imageUrl, finalUrl),
    links: parsed.links,
  };
}

/** For image verification: fetch the bytes, not the page. */
export async function fetchImage(
  rawUrl: string,
  maxBytes = 4_000_000,
): Promise<{ ok: boolean; mimeType: string | null; base64: string | null; bytes: number; error: string | null }> {
  const safety = isSafeToFetch(rawUrl);
  if (!safety.ok) return { ok: false, mimeType: null, base64: null, bytes: 0, error: `refused: ${safety.reason}` };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(rawUrl, {
      signal: controller.signal,
      cache: "no-store",
      headers: { "user-agent": USER_AGENT, accept: "image/*" },
    });
    if (!response.ok) return { ok: false, mimeType: null, base64: null, bytes: 0, error: `HTTP ${response.status}` };

    const mimeType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) {
      return { ok: false, mimeType, base64: null, bytes: 0, error: `unsupported image type: ${mimeType || "unknown"}` };
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > maxBytes) {
      return { ok: false, mimeType, base64: null, bytes: buffer.byteLength, error: "image too large" };
    }
    return { ok: true, mimeType, base64: buffer.toString("base64"), bytes: buffer.byteLength, error: null };
  } catch (error) {
    return {
      ok: false, mimeType: null, base64: null, bytes: 0,
      error: error instanceof Error ? error.message : "network error",
    };
  } finally {
    clearTimeout(timer);
  }
}
