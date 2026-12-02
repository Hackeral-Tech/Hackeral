/* URL and text identity.
 *
 * Two different pages can describe one hackathon, and one page can be reached by five
 * URLs. Everything downstream — dedupe, corroboration, monitoring — depends on this file
 * agreeing with itself, so it is pure and has no network access.
 */

import { createHash } from "node:crypto";

const TRACKING_PARAMS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
  "utm_name", "utm_cid", "utm_reader", "utm_referrer", "utm_social", "utm_social-type",
  "fbclid", "gclid", "gclsrc", "dclid", "msclkid", "twclid", "igshid", "mkt_tok",
  "ref", "ref_src", "ref_url", "referrer", "source", "mc_cid", "mc_eid", "_hsenc",
  "_hsmi", "vero_id", "oly_anon_id", "oly_enc_id", "rb_clickid", "s_cid", "trk",
  "trkCampaign", "sc_campaign", "sc_channel", "sc_content", "sc_medium", "sc_outcome",
]);

/** Hosts whose URLs wrap a real destination in a query parameter. */
const REDIRECT_WRAPPERS: Array<{ host: string; param: string }> = [
  { host: "l.facebook.com", param: "u" },
  { host: "lm.facebook.com", param: "u" },
  { host: "l.instagram.com", param: "u" },
  { host: "l.linkedin.com", param: "url" },
  { host: "www.google.com", param: "q" },
  { host: "google.com", param: "q" },
  { host: "away.vk.com", param: "to" },
];

const SOCIAL_HOSTS = [
  "x.com", "twitter.com", "instagram.com", "facebook.com", "fb.com", "linkedin.com",
  "tiktok.com", "youtube.com", "youtu.be", "threads.net", "reddit.com", "medium.com",
  "whatsapp.com", "wa.me", "t.me", "telegram.me", "discord.com", "discord.gg",
];

/** Multi-label public suffixes we care about in Nigeria and across Africa. */
const MULTI_LABEL_SUFFIXES = [
  "co.uk", "org.uk", "ac.uk", "gov.uk",
  "com.ng", "org.ng", "gov.ng", "edu.ng", "net.ng", "sch.ng", "i.ng",
  "co.za", "org.za", "gov.za", "ac.za",
  "co.ke", "or.ke", "go.ke", "ac.ke",
  "com.gh", "org.gh", "gov.gh", "edu.gh",
  "co.tz", "or.tz", "go.tz",
  "com.eg", "com.au", "co.in", "co.jp", "com.br", "com.sg", "com.my",
];

export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function domainOf(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** The bit a reader would call "the site": `news.bbc.co.uk` -> `bbc.co.uk`. */
export function registrableDomain(value: string): string {
  const host = domainOf(value);
  if (!host) return "";
  const labels = host.split(".").filter(Boolean);
  if (labels.length <= 2) return host;

  const lastTwo = labels.slice(-2).join(".");
  if (MULTI_LABEL_SUFFIXES.includes(lastTwo) && labels.length >= 3) {
    return labels.slice(-3).join(".");
  }
  return lastTwo;
}

/** Unwrap facebook/linkedin/google redirect links to the real destination. */
function unwrap(raw: string): string {
  let current = raw;
  for (let depth = 0; depth < 3; depth += 1) {
    let url: URL;
    try {
      url = new URL(current);
    } catch {
      return current;
    }
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    const wrapper = REDIRECT_WRAPPERS.find((entry) => entry.host === host || entry.host === url.hostname);
    if (!wrapper) return current;
    const target = url.searchParams.get(wrapper.param);
    if (!target || !isHttpUrl(target)) return current;
    current = target;
  }
  return current;
}

/**
 * The canonical form of a URL. Used as the identity of a candidate, so it must be stable:
 * same page in, same string out, whatever tracking parameters the share button added.
 */
export function canonicalizeUrl(raw: string): string {
  if (typeof raw !== "string" || !raw.trim()) return "";

  let value = raw.trim();
  // Bare domains in search results are common; treat them as https.
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value) && /^[\w.-]+\.[a-z]{2,}/i.test(value)) {
    value = `https://${value}`;
  }
  value = unwrap(value);

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";

  url.protocol = "https:";
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  url.hash = "";

  // Drop default ports that the URL parser keeps.
  if ((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80")) {
    url.port = "";
  }

  // AMP and print variants are the same page.
  if (/\/amp\/?$/i.test(url.pathname)) url.pathname = url.pathname.replace(/\/amp\/?$/i, "/");
  if (/\/(print|printable)\/?$/i.test(url.pathname)) url.pathname = url.pathname.replace(/\/(print|printable)\/?$/i, "/");

  const kept: Array<[string, string]> = [];
  url.searchParams.forEach((val, key) => {
    if (TRACKING_PARAMS.has(key)) return;
    if (key.startsWith("utm_") || key.startsWith("pk_")) return;
    kept.push([key, val]);
  });
  kept.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));

  url.search = "";
  for (const [key, val] of kept) url.searchParams.append(key, val);

  // `/foo` and `/foo/` are one page. The root stays `/`.
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");

  return url.toString();
}

export function isSocialUrl(value: string): boolean {
  const host = domainOf(value);
  if (!host) return false;
  return SOCIAL_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

export function hostMatches(value: string, domain: string): boolean {
  const host = domainOf(value);
  const target = domain.replace(/^www\./, "").toLowerCase();
  if (!host || !target) return false;
  return host === target || host.endsWith(`.${target}`);
}

export function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/** Lowercase, strip punctuation and accents, collapse whitespace. */
export function normalizeTitle(value: string): string {
  return (value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Words too common to say anything about whether two titles are the same event. */
const TITLE_STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "for", "in", "at", "to", "on", "by", "with",
  "hackathon", "hackathons", "hack", "challenge", "competition", "contest", "cup",
  "apply", "applications", "open", "now", "registration", "register", "call",
]);

export function titleTokens(value: string): string[] {
  return normalizeTitle(value)
    .split(" ")
    .filter((token) => token.length > 1 && !TITLE_STOPWORDS.has(token) && !/^\d{4}$/.test(token));
}

/** Key for "is this the same page?" — canonical URL, with the title as a tie-breaker so
 *  that a site serving every event from one URL still yields distinct candidates. */
export function candidateFingerprint(canonicalUrl: string, title: string): string {
  // Canonicalise defensively: a caller holding a raw URL must get the same identity.
  return sha256(`${canonicalizeUrl(canonicalUrl)}\u0000${normalizeTitle(title)}`);
}

/** Key for "is this the same event announced elsewhere?" */
export function eventFingerprint(input: {
  title: string;
  organiser?: string | null;
  start?: string | null;
}): string {
  const tokens = titleTokens(input.title).sort().join(" ");
  return sha256(
    [tokens, normalizeTitle(input.organiser ?? ""), (input.start ?? "").slice(0, 7)].join("\u0000"),
  );
}

/** Fingerprint of the visible text of a page: changes when the page changes. */
export function contentFingerprint(text: string): string {
  return sha256(normalizeText(text).slice(0, 20_000));
}

export function normalizeText(value: string): string {
  return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Jaccard similarity over word sets. Cheap, symmetric, good enough for descriptions. */
export function similarity(a: string, b: string): number {
  const setOf = (text: string) =>
    new Set(
      normalizeTitle(text)
        .split(" ")
        .filter((token) => token.length > 2 && !TITLE_STOPWORDS.has(token)),
    );
  const left = setOf(a);
  const right = setOf(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / (left.size + right.size - shared);
}

export function slugify(value: string): string {
  return (value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

/* ---------------------------------------------------------------- dates ---- */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Lagos is UTC+1 all year; there is no daylight saving to get wrong. */
export function lagosToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return Number.NaN;
  return Math.round((to - from) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  const base = Date.parse(`${iso}T00:00:00Z`);
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10);
}

const MONTH_NAMES = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

/**
 * A yyyy-mm-dd or ISO timestamp, tolerant of the variants pages actually publish.
 * Month-name dates are parsed by hand: letting `Date.parse` treat "12 March 2027" as local
 * midnight shifts the day backwards in any timezone west of UTC, which is exactly the
 * off-by-one-day bug a deadline cannot afford.
 */
export function coerceDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = value.trim();
  if (!raw) return null;

  if (isIsoDate(raw.slice(0, 10))) return raw.slice(0, 10);

  // "12 March 2027", "12th of March 2027", "March 12, 2027"
  const dayFirst = raw.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([A-Za-z]+)\.?,?\s+(\d{4})$/);
  if (dayFirst) {
    const month = MONTH_NAMES.indexOf(dayFirst[2].toLowerCase());
    if (month >= 0) return isoFromParts(Number(dayFirst[3]), month + 1, Number(dayFirst[1]));
  }
  const monthFirst = raw.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
  if (monthFirst) {
    const month = MONTH_NAMES.indexOf(monthFirst[1].toLowerCase());
    if (month >= 0) return isoFromParts(Number(monthFirst[3]), month + 1, Number(monthFirst[2]));
  }

  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

function isoFromParts(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}
