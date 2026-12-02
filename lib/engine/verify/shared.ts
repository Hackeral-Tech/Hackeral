/* Shared machinery for the eight verification modules.
 *
 * A module never decides "publish". It reports findings with machine-stable codes and a
 * 0..1 sub-score. The scorer weights the sub-scores; the decision engine reads the
 * findings. That separation is what keeps "a high score must never override a critical
 * verification failure" true in code and not just in a comment. */

import type { FetchedPage, fetchImage, fetchPage } from "../fetch";
import type { EngineConfig, ExtractedOpportunity, Finding, VerificationModule, VerificationModuleId } from "../types";

export type DuplicateHint = {
  eventId: string;
  code: string;
  title: string;
  organiserName: string | null;
  start: string | null;
  applicationUrl: string | null;
  sourceUrl: string | null;
  description: string | null;
};

export type VerifyContext = {
  extracted: ExtractedOpportunity;
  page: FetchedPage;
  /** Every source page retrieved for this candidate, best first. */
  sources: FetchedPage[];
  config: EngineConfig;
  /** Lagos-local ISO date: today. */
  today: string;
  /** Already-published opportunities, for the duplicate module. */
  existing: DuplicateHint[];
  /** sha256 of images already used by published opportunities. */
  knownImageHashes?: Array<{ hash: string; eventId: string }>;
  /** Injected in tests so no module reaches the network. */
  io?: {
    fetchPage?: typeof fetchPage;
    fetchImage?: typeof fetchImage;
  };
};

export type VerifyModule = (ctx: VerifyContext) => Promise<VerificationModule> | VerificationModule;

export const MODULE_IDS: VerificationModuleId[] = [
  "authenticity", "relevance", "application", "deadline", "location", "prize", "image", "duplicate",
];

const STATUS_RANK: Record<string, number> = { skipped: 0, pass: 1, warn: 2, fail: 3 };

export function worstStatus(findings: Finding[]): VerificationModule["status"] {
  let worst = "pass";
  for (const finding of findings) {
    if ((STATUS_RANK[finding.status] ?? 0) > (STATUS_RANK[worst] ?? 0)) worst = finding.status;
  }
  return worst as VerificationModule["status"];
}

export function finding(
  code: string,
  status: Finding["status"],
  message: string,
  extra: Partial<Finding> = {},
): Finding {
  return { code, status, message, ...extra };
}

/**
 * Build a module result. `score` is supplied by the module because only it knows what a
 * warn means for its own dimension; when omitted it is derived from the findings.
 */
export function moduleResult(input: {
  id: VerificationModuleId;
  critical: boolean;
  findings: Finding[];
  score?: number;
  data?: Record<string, unknown>;
}): VerificationModule {
  const status = worstStatus(input.findings);
  const derived = status === "fail" ? 0 : status === "warn" ? 0.55 : status === "skipped" ? 0.5 : 1;
  const score = input.score ?? derived;
  return {
    id: input.id,
    status,
    critical: input.critical,
    findings: input.findings,
    score: Math.max(0, Math.min(1, score)),
    data: input.data,
  };
}

/** The page text we are allowed to cite, lowercased, for evidence grounding. */
export function corpus(ctx: VerifyContext): string {
  return [ctx.page.text, ...ctx.sources.map((source) => source.text)]
    .join("\n")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function normaliseForMatch(value: string): string {
  return value.toLowerCase().replace(/[\s\u2019'"]+/g, " ").replace(/[^\w\s.,:/-]/g, "").trim();
}

/**
 * Is the quoted evidence actually on the page? This is the cheapest defence against a
 * model that invents a sentence: the quote has to exist in the text we fetched.
 * Returns null when there is no quote to check.
 */
export function quoteIsGrounded(quote: string | null, source: string): boolean | null {
  if (!quote || quote.trim().length < 3) return null;
  const haystack = normaliseForMatch(source);
  const needle = normaliseForMatch(quote);
  if (!needle) return null;
  if (haystack.includes(needle)) return true;

  // A long quote may be split by inline markup; test its longest few words.
  const words = needle.split(" ").filter((word) => word.length > 3);
  if (words.length < 4) return false;
  const window = words.slice(0, Math.min(6, words.length)).join(" ");
  return haystack.includes(window);
}

export type GroundingReport = {
  /** Fraction of explicit claims whose quote was found on the page. */
  ratio: number;
  checked: number;
  grounded: number;
  ungroundedFields: string[];
};

export function grounding(ctx: VerifyContext): GroundingReport {
  const source = corpus(ctx);
  const ungroundedFields: string[] = [];
  let checked = 0;
  let grounded = 0;

  for (const [key, field] of Object.entries(ctx.extracted)) {
    if (!field?.value || field.kind !== "explicit") continue;
    const verdict = quoteIsGrounded(field.evidenceText, source);
    if (verdict === null) continue;
    checked += 1;
    if (verdict) grounded += 1;
    else ungroundedFields.push(key);
  }

  return {
    ratio: checked === 0 ? 0.5 : grounded / checked,
    checked,
    grounded,
    ungroundedFields,
  };
}

/** Does the text anywhere mention this number? Used to confirm a prize amount. */
export function mentionsNumber(corpusText: string, value: string): boolean {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return false;
  const candidates = new Set<string>([digits]);
  // 2,500,000 and 2500000 and 2.5m are the same claim.
  if (digits.length >= 7 && digits.endsWith("000")) {
    candidates.add(String(Number(digits) / 1_000_000));
  }
  const compact = corpusText.replace(/[,_\s]/g, "");
  return [...candidates].some((candidate) => compact.includes(candidate));
}

export const NIGERIAN_STATES = [
  "abia", "adamawa", "akwa ibom", "anambra", "bauchi", "bayelsa", "benue", "borno",
  "cross river", "delta", "ebonyi", "edo", "ekiti", "enugu", "gombe", "imo", "jigawa",
  "kaduna", "kano", "katsina", "kebbi", "kogi", "kwara", "lagos", "nasarawa", "niger",
  "ogun", "ondo", "osun", "oyo", "plateau", "rivers", "sokoto", "taraba", "yobe",
  "zamfara", "fct", "abuja",
];

export const NIGERIAN_CITIES = [
  "lagos", "abuja", "kano", "ibadan", "port harcourt", "benin city", "kaduna", "jos",
  "enugu", "aba", "onitsha", "warri", "owerri", "uyo", "calabar", "maiduguri", "zaria",
  "akure", "osogbo", "abeokuta", "asaba", "makurdi", "lafia", "minna", "bauchi", "gombe",
  "damaturu", "yola", "jalingo", "sokoto", "katsina", "dutse", "birnin kebbi", "awka",
  "umuahia", "yenagoa", "ado ekiti", "abakaliki", "lokoja", "nnewi", "ikeja", "yaba",
  "lekki", "ajah", "surulere", "badagry", "epe",
];

export const NIGERIA_NAMES = ["nigeria", "nigerian", "ng"];

/** Is any of these values recognisably Nigerian? */
export function isNigerianPlace(values: Array<string | null | undefined>): boolean {
  const haystack = values.filter(Boolean).join(" ").toLowerCase();
  if (!haystack.trim()) return false;
  if (NIGERIA_NAMES.some((name) => new RegExp(`\\b${name}\\b`).test(haystack))) return true;
  return [...NIGERIAN_STATES, ...NIGERIAN_CITIES].some((place) => haystack.includes(place));
}

export function saysRemote(text: string): boolean {
  return /\b(remote|online|virtual|anywhere in the world|worldwide|global)\b/i.test(text);
}

/** Amount of text, in characters, that reads like an application page. */
export function applicationSignals(text: string): number {
  const patterns = [
    /\bapply\b/, /\bapplication\b/, /\bregister\b/, /\bregistration\b/, /\bsubmit\b/,
    /\bform\b/, /\bdeadline\b/, /\beligib/, /\bteam\b/, /\bentry\b/,
  ];
  return patterns.reduce((count, pattern) => count + (pattern.test(text) ? 1 : 0), 0);
}
