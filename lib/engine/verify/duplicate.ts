/* H. Duplicate verification — is this event already in the directory?
 *
 * Two pages announcing one hackathon are one opportunity, not two. Corroborating sources
 * are merged onto the existing record instead of creating a rival listing; publishing a
 * duplicate is a blocking failure. */

import type { VerificationModule } from "../types";
import { finding, moduleResult, type VerifyContext } from "./shared";
import { canonicalizeUrl, daysBetween, normalizeTitle, similarity } from "../url";

const TITLE_SIMILAR_THRESHOLD = 0.82;
const DESCRIPTION_SIMILAR_THRESHOLD = 0.72;

export type DuplicateMatch = {
  eventId: string;
  code: string;
  title: string;
  reason: string;
  confidence: "certain" | "likely";
};

export function verifyDuplicate(ctx: VerifyContext): VerificationModule {
  const findings = [];
  const { extracted, existing } = ctx;

  const applicationUrl = canonicalizeUrl(extracted.applicationUrl.value ?? "");
  const sourceUrl = canonicalizeUrl(extracted.sourceUrl.value ?? ctx.page.finalUrl);
  const title = extracted.title.value ?? "";
  const organiser = (extracted.organiser.value ?? "").toLowerCase();
  const start = extracted.eventStart.value;

  const match: DuplicateMatch | null = findDuplicate({ applicationUrl, sourceUrl, title, organiser, start, description: extracted.description.value, existing });

  if (!match) {
    findings.push(finding("duplicate.none", "pass", `No duplicate of ${existing.length} published opportunities.`));
    return moduleResult({
      id: "duplicate",
      critical: true,
      findings,
      score: 1,
      data: { duplicateOf: null, compared: existing.length },
    });
  }

  findings.push(
    finding(
      `duplicate.${match.confidence}`,
      "fail",
      `Already published as "${match.title}" (${match.code}): ${match.reason}.`,
      { url: `/event/${match.code}` },
    ),
  );

  return moduleResult({
    id: "duplicate",
    critical: true,
    findings,
    score: 0,
    data: { duplicateOf: match, compared: existing.length },
  });
}

function findDuplicate(input: {
  applicationUrl: string;
  sourceUrl: string;
  title: string;
  organiser: string;
  start: string | null;
  description: string | null;
  existing: VerifyContext["existing"];
}): DuplicateMatch | null {
  for (const event of input.existing) {
    /* Same application link is the strongest possible signal. */
    if (input.applicationUrl && event.applicationUrl) {
      if (canonicalizeUrl(event.applicationUrl) === input.applicationUrl) {
        return { eventId: event.eventId, code: event.code, title: event.title, reason: "same application URL", confidence: "certain" };
      }
    }
    if (input.sourceUrl && event.sourceUrl && canonicalizeUrl(event.sourceUrl) === input.sourceUrl) {
      return { eventId: event.eventId, code: event.code, title: event.title, reason: "same source page", confidence: "certain" };
    }

    const sameTitle = normalizeTitle(event.title) === normalizeTitle(input.title);
    const titleSimilarity = similarity(event.title, input.title);
    const sameOrganiser = Boolean(input.organiser) && normalizeTitle(event.organiserName ?? "") === normalizeTitle(input.organiser);
    const dayGap =
      input.start && event.start ? Math.abs(daysBetween(event.start, input.start)) : null;
    const samePeriod = dayGap === null ? false : dayGap <= 7;

    if (sameTitle && (samePeriod || dayGap === null)) {
      return { eventId: event.eventId, code: event.code, title: event.title, reason: "same title and dates", confidence: "certain" };
    }
    if (titleSimilarity >= TITLE_SIMILAR_THRESHOLD && sameOrganiser) {
      return { eventId: event.eventId, code: event.code, title: event.title, reason: `similar title from the same organiser (${Math.round(titleSimilarity * 100)}%)`, confidence: "likely" };
    }
    if (titleSimilarity >= TITLE_SIMILAR_THRESHOLD && samePeriod) {
      return { eventId: event.eventId, code: event.code, title: event.title, reason: `similar title and dates (${Math.round(titleSimilarity * 100)}%)`, confidence: "likely" };
    }
    if (input.description && event.description) {
      const descriptionSimilarity = similarity(input.description, event.description);
      if (descriptionSimilarity >= DESCRIPTION_SIMILAR_THRESHOLD && samePeriod) {
        return {
          eventId: event.eventId,
          code: event.code,
          title: event.title,
          reason: `same description and dates (${Math.round(descriptionSimilarity * 100)}%)`,
          confidence: "likely",
        };
      }
    }
  }
  return null;
}

/** The duplicate collection is scanned in memory; this caps the read. */
export const DUPLICATE_SCAN_LIMIT = 500;
export { findDuplicate };
