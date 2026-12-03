/* Publishing.
 *
 * A candidate that passed every check becomes a normal Hackeral event — the same document
 * shape the directory, the sitemap and the saved-events dashboard already read — plus the
 * engine's own fields on the side. Nothing here bypasses the public pages: if the document
 * is right, the listing appears; if it is not, nothing downstream can rescue it.
 *
 * Everything an automatic publish writes is also recorded as a version, so a bad publish
 * can be retracted and a good one can be explained. */

import { FieldValue } from "firebase-admin/firestore";
import type { Db } from "./store";
import { COLLECTIONS, log, nowIso } from "./store";
import { lifecycleFor } from "./lifecycle";
import { notifyNearby } from "./notify";
import type {
  CandidateDoc,
  DecisionRecord,
  EngineConfig,
  ExtractedOpportunity,
  ScoreBreakdown,
  VerificationModule,
} from "./types";
import { isIsoDate, slugify } from "./url";

const FORMAT_LABEL: Record<string, string> = {
  in_person: "In person",
  remote: "Remote",
  hybrid: "Hybrid",
};

const CURRENCY_SYMBOL: Record<string, string> = {
  NGN: "₦", USD: "$", EUR: "€", GBP: "£", KES: "KSh", ZAR: "R", GHS: "GH₵",
};

export function prizeLabel(extracted: ExtractedOpportunity): string {
  const amount = extracted.prizeAmount.value ? Number.parseFloat(extracted.prizeAmount.value) : null;
  const currency = extracted.prizeCurrency.value ?? "NGN";
  if (amount && Number.isFinite(amount)) {
    const symbol = CURRENCY_SYMBOL[currency] ?? `${currency} `;
    return `${symbol}${amount.toLocaleString("en-NG")}`;
  }
  if (extracted.prizeDistribution.value) return extracted.prizeDistribution.value.slice(0, 120);
  return "Prize on request";
}

function teamSizeLabel(value: string | null): string {
  if (!value) return "1–4";
  const numbers = value.match(/\d+/g);
  if (!numbers?.length) return value.slice(0, 20);
  if (numbers.length === 1) return numbers[0];
  return `${numbers[0]}–${numbers[numbers.length - 1]}`;
}

function splitTracks(value: string | null): string[] {
  if (!value) return ["Open"];
  const tracks = value
    .split(/[,;/|]/)
    .map((track) => track.trim())
    .filter((track) => track.length > 1 && track.length < 40)
    .slice(0, 6);
  return tracks.length ? tracks : ["Open"];
}

/** Words the directory search can match with `array-contains`. */
function searchTokens(parts: Array<string | null | undefined>): string[] {
  const tokens = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    for (const token of String(part).toLowerCase().split(/[^a-z0-9]+/)) {
      if (token.length >= 3) tokens.add(token);
    }
  }
  return [...tokens].slice(0, 200);
}

async function allocateCode(db: Db): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const existing = await db.collection(COLLECTIONS.events).where("code", "==", code).limit(1).get();
    if (existing.empty) return code;
  }
  throw new Error("could not allocate a unique event code");
}

export async function upsertOrganiser(input: {
  db: Db;
  name: string;
  website: string | null;
  city: string | null;
  domain: string | null;
  sourceUrl: string;
}): Promise<string> {
  const slug = slugify(input.name) || "organiser";
  const ref = input.db.collection(COLLECTIONS.organisers).doc(slug);
  const existing = await ref.get();
  const at = nowIso();

  if (!existing.exists) {
    await ref.set({
      slug,
      name: input.name,
      website: input.website,
      domain: input.domain,
      city: input.city,
      bio: "",
      verified: false,
      trust: "unverified",
      sources: [input.sourceUrl],
      opportunityCount: 1,
      createdAt: at,
      updatedAt: at,
    });
    return slug;
  }

  const data = existing.data() ?? {};
  const sources = new Set<string>([...(Array.isArray(data.sources) ? data.sources : []), input.sourceUrl]);
  await ref.set(
    {
      name: data.name || input.name,
      website: data.website || input.website,
      domain: data.domain || input.domain,
      city: data.city || input.city,
      sources: [...sources].slice(0, 50),
      opportunityCount: FieldValue.increment(1),
      updatedAt: at,
    },
    { merge: true },
  );
  return slug;
}

export type PublishInput = {
  db: Db;
  candidate: CandidateDoc;
  extracted: ExtractedOpportunity;
  modules: VerificationModule[];
  breakdown: ScoreBreakdown;
  decision: DecisionRecord;
  config: EngineConfig;
  today: string;
  revalidate?: boolean;
};

export type PublishResult =
  | { ok: true; eventId: string; code: string; slug: string }
  | { ok: false; error: string };

/** Turn a verified candidate into a live listing. Idempotent per candidate. */
export async function publishOpportunity(input: PublishInput): Promise<PublishResult> {
  const { db, candidate, extracted, modules, breakdown, decision, config, today } = input;

  if (candidate.status === "published" && candidate.publishedEventId) {
    return { ok: true, eventId: candidate.publishedEventId, code: candidate.publishedCode ?? "", slug: "" };
  }

  const title = extracted.title.value;
  if (!title) return { ok: false, error: "candidate has no title" };

  const start = extracted.eventStart.value;
  const end = extracted.eventEnd.value;
  const deadline = extracted.applicationDeadline.value;

  /* A public listing is sorted by deadline and shows dates on every card. Without three
   * real dates it cannot be presented honestly, so it is not published at all. */
  if (!isIsoDate(start) || !isIsoDate(end) || !isIsoDate(deadline)) {
    return { ok: false, error: "a listing needs a real start date, end date and deadline" };
  }

  const format = extracted.eventFormat.value ?? "in_person";
  const remote = format === "remote";
  const city = remote ? "Remote" : extracted.city.value ?? "Nigeria";
  const state = remote ? "Nigeria" : extracted.state.value ?? "Nigeria";

  const organiserName = extracted.organiser.value ?? "Organiser";
  const organiserWebsite = extracted.organiserWebsite.value;
  const organiserDomain = (() => {
    if (!organiserWebsite) return null;
    try {
      return new URL(organiserWebsite).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  })();

  const organiserId = await upsertOrganiser({
    db,
    name: organiserName,
    website: organiserWebsite,
    city: remote ? null : extracted.city.value,
    domain: organiserDomain,
    sourceUrl: candidate.url,
  });

  const code = await allocateCode(db);
  const slug = `${slugify(title)}-${code}`;
  const at = nowIso();

  const lifecycle = lifecycleFor(
    { start, end, deadline, applicationOpens: extracted.applicationOpens.value },
    today,
    config.closingSoonDays,
  );

  const summary = extracted.description.value?.slice(0, 400) ?? title;
  const tracks = splitTracks(extracted.tracks.value);
  const coverUrl = extracted.flyerUrl.value ?? candidate.sources[0]?.imageUrl ?? null;
  const imageModule = modules.find((module) => module.id === "image");
  const imageHash = (imageModule?.data as { imageHash?: string } | undefined)?.imageHash ?? null;

  const doc = {
    code,
    slug,
    title,
    titleLower: title.trim().toLowerCase(),
    summary,
    description: [summary],
    schedule: [],
    organizer: { slug: organiserId, name: organiserName, city, bio: "" },
    city,
    citySlug: slugify(city),
    state,
    country: extracted.country.value ?? "NG",
    format: FORMAT_LABEL[format] ?? "In person",
    venue: remote ? "Online" : extracted.venue.value ?? city,
    start,
    end,
    deadline,
    applicationOpens: extracted.applicationOpens.value,
    year: start ? Number(start.slice(0, 4)) : null,
    prize: prizeLabel(extracted),
    prizeAmount: extracted.prizeAmount.value ? Number.parseFloat(extracted.prizeAmount.value) : null,
    prizeCurrency: extracted.prizeCurrency.value,
    prizeDistribution: extracted.prizeDistribution.value,
    applicationFee: extracted.applicationFee.value,
    teamSize: teamSizeLabel(extracted.teamSize.value),
    tracks,
    eligibility: extracted.eligibility.value ?? "Open to builders in Nigeria.",
    applyUrl: extracted.applicationUrl.value ?? candidate.url,
    coverUrl,
    imageHash,
    status: "published",
    source: "engine",
    sourceUrl: candidate.url,
    auto: true,
    confidence: null,
    verifiedAt: at,
    createdAt: at,
    publishedAt: at,
    updatedAt: at,

    /* Engine fields, kept out of the way of the existing public shape. */
    lifecycleStatus: lifecycle.status,
    lifecycleLabel: lifecycle.label,
    organisersId: organiserId,
    category: extracted.category.value ?? candidate.category,
    subcategory: extracted.subcategory.value,
    opportunityType: extracted.opportunityType.value ?? "other",
    searchTokens: searchTokens([
      title, summary, city, state, organiserName, ...tracks,
      extracted.category.value, extracted.opportunityType.value,
    ]),
    score: breakdown.total,
    scoreBreakdown: breakdown,
    decision,
    candidateId: candidate.id ?? null,
    verificationSummary: modules.map((module) => ({
      id: module.id,
      status: module.status,
      score: module.score,
    })),
    /* No `ogImagePath`: the static generator writes files at build time, and Vercel's
     * filesystem is read-only, so an engine event uses the site-wide card until a dynamic
     * image route exists. Storing a path that does not serve would be a dead link. */
    lastMonitoredAt: null,
    deadlineChangedAt: null,
    cancelled: false,
    retracted: false,
  };

  try {
    const created = await db.collection(COLLECTIONS.events).add(doc);
    const eventId = created.id;

    /* Evidence, media and the first version live with the opportunity. */
    const batch = db.batch();

    for (const source of candidate.sources) {
      batch.set(db.collection(COLLECTIONS.events).doc(eventId).collection("sources").doc(), {
        ...source,
        savedAt: at,
      });
    }

    if (coverUrl) {
      batch.set(db.collection(COLLECTIONS.events).doc(eventId).collection("assets").doc(), {
        type: "cover",
        url: coverUrl,
        hash: imageHash,
        source: "page",
        savedAt: at,
      });
    }
    if (extracted.logoUrl.value) {
      batch.set(db.collection(COLLECTIONS.events).doc(eventId).collection("assets").doc(), {
        type: "logo",
        url: extracted.logoUrl.value,
        hash: null,
        source: "page",
        savedAt: at,
      });
    }

    batch.set(db.collection(COLLECTIONS.events).doc(eventId).collection("versions").doc("v1"), {
      version: 1,
      at,
      reason: "published",
      actor: "engine",
      snapshot: { ...doc },
    });

    await batch.commit();

    await input.db.collection(COLLECTIONS.candidates).doc(candidate.id!).set(
      {
        status: "published",
        publishedEventId: eventId,
        publishedCode: code,
        nextAttemptAt: null,
        updatedAt: at,
      },
      { merge: true },
    );

    await log(db, {
      candidateId: candidate.id ?? null,
      eventId,
      stage: "publish",
      status: "published",
      message: `Published "${title}" as ${code} with a score of ${breakdown.total}.`,
      detail: { score: breakdown.total, decision: decision.decision },
    });

    if (input.revalidate !== false) await revalidatePublished(code, slug);

    /* Tell the people who said they are in this city. Best-effort: a mail failure must
     * never undo a publish. */
    await notifyNearby(db, { title, city, code, deadline, summary }).catch(() => 0);

    return { ok: true, eventId, code, slug };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown publish error";
    await log(db, {
      candidateId: candidate.id ?? null,
      stage: "publish",
      status: "failed",
      message: `Publishing failed: ${message}`,
    });
    return { ok: false, error: message };
  }
}

/** The public pages read a published event; they must be told it exists. */
async function revalidatePublished(code: string, slug: string): Promise<void> {
  try {
    const { revalidatePath } = await import("next/cache");
    for (const path of ["/", "/hackathons", "/search", `/event/${code}`, `/organisers`, `/sitemap.xml`]) {
      try {
        revalidatePath(path);
      } catch {
        /* not every path is a route; ignore */
      }
    }
    if (slug) {
      try {
        revalidatePath(`/event/${code}`);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* outside a Next request (tests, CLI) there is nothing to revalidate */
  }
}

export type RetractResult = { ok: boolean; error?: string };

/**
 * Rollback. The record is kept and marked, never deleted: history is the audit trail.
 * `retracted` keeps it out of the directory while the version log explains why.
 */
export async function retractOpportunity(
  db: Db,
  eventId: string,
  reason: string,
  actor: string,
): Promise<RetractResult> {
  try {
    const ref = db.collection(COLLECTIONS.events).doc(eventId);
    const snap = await ref.get();
    if (!snap.exists) return { ok: false, error: "event not found" };

    const at = nowIso();
    await ref.set(
      {
        retracted: true,
        retractedAt: at,
        retractedReason: reason,
        status: "retracted",
        updatedAt: at,
      },
      { merge: true },
    );

    await ref.collection("versions").add({
      version: Date.now(),
      at,
      reason: "retracted",
      actor,
      note: reason,
      snapshot: snap.data(),
    });

    await log(db, {
      eventId,
      stage: "retract",
      status: "retracted",
      message: `Retracted: ${reason}`,
      detail: { actor },
    });

    try {
      const { revalidatePath } = await import("next/cache");
      revalidatePath("/");
      revalidatePath("/hackathons");
    } catch {
      /* no-op outside Next */
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "unknown error" };
  }
}

/** Append a version when the monitor changes an opportunity. */
export async function saveVersion(
  db: Db,
  eventId: string,
  snapshot: Record<string, unknown>,
  reason: string,
  note?: string,
): Promise<void> {
  try {
    await db.collection(COLLECTIONS.events).doc(eventId).collection("versions").add({
      version: Date.now(),
      at: nowIso(),
      reason,
      actor: "monitor",
      note: note ?? null,
      snapshot,
    });
  } catch {
    /* a missing version is bad but not fatal to the update it describes */
  }
}
