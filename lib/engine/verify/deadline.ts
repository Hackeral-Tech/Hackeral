/* D. Deadline verification — is the call still open, and does the date make sense?
 *
 * The directory's core promise is "these are open right now". An expired call published as
 * open is the single worst error this engine can make, so an expired explicit deadline is a
 * blocking failure, not a warning. */

import type { VerificationModule } from "../types";
import { finding, moduleResult, type VerifyContext } from "./shared";
import { daysBetween } from "../url";

export function verifyDeadline(ctx: VerifyContext): VerificationModule {
  const findings = [];
  const { extracted, today } = ctx;
  const text = [ctx.page.text, ...ctx.sources.map((source) => source.text)].join("\n");

  const deadline = extracted.applicationDeadline;
  const opens = extracted.applicationOpens;
  const start = extracted.eventStart;
  const end = extracted.eventEnd;

  let daysLeft: number | null = null;

  if (!deadline.value) {
    findings.push(
      finding("deadline.missing", "warn", "No application deadline is stated on the page; the listing cannot show how long is left."),
    );
  } else if (deadline.kind === "inferred" || deadline.confidence === "low") {
    findings.push(
      finding("deadline.inferred", "warn", `The deadline ${deadline.value} was inferred rather than stated.`, {
        evidence: deadline.evidenceText,
      }),
    );
  } else {
    findings.push(finding("deadline.explicit", "pass", `Deadline stated on the page: ${deadline.value}.`));
  }

  if (deadline.value) {
    daysLeft = daysBetween(today, deadline.value);

    if (Number.isNaN(daysLeft)) {
      findings.push(finding("deadline.unreadable", "fail", `The deadline "${deadline.value}" is not a readable date.`));
    } else if (daysLeft < 0) {
      findings.push(
        finding("deadline.expired", "fail", `Applications closed ${Math.abs(daysLeft)} day(s) ago (${deadline.value}).`, {
          evidence: deadline.evidenceText,
        }),
      );
    } else if (daysLeft === 0) {
      findings.push(finding("deadline.closes_today", "warn", "Applications close today."));
    } else {
      findings.push(finding("deadline.open", "pass", `${daysLeft} day(s) left to apply.`));
    }

    if (daysLeft > 400) {
      findings.push(
        finding("deadline.implausible", "warn", `A deadline ${daysLeft} days away is unusual and may be a typo.`),
      );
    }
  }

  /* Ordering contradictions. */
  if (opens.value && deadline.value && opens.value > deadline.value) {
    findings.push(
      finding("deadline.opens_after_close", "fail", `Applications open (${opens.value}) after the deadline (${deadline.value}).`),
    );
  }
  if (deadline.value && end.value && deadline.value > end.value) {
    findings.push(
      finding("deadline.after_event", "warn", `The application deadline (${deadline.value}) is after the event ends (${end.value}).`),
    );
  }
  if (start.value && end.value && start.value > end.value) {
    findings.push(finding("deadline.start_after_end", "fail", `The event starts (${start.value}) after it ends (${end.value}).`));
  }

  /* Closure language on the page outweighs a stale date. */
  if (/\b(applications?|entries|submissions?) (are )?(now )?closed\b|\bno longer accepting\b|\bregistration (is )?closed\b/i.test(text)) {
    findings.push(
      finding("deadline.page_says_closed", "warn", "The page itself says applications are closed, whatever date it shows."),
    );
  }
  if (/\bdeadline (has been |was |is )?(extended|postponed)\b|\bextended to\b/i.test(text)) {
    findings.push(finding("deadline.extended", "warn", "The page mentions an extended deadline; confirm which date applies."));
  }
  if (/\brolling (applications|basis|admissions)\b/i.test(text)) {
    findings.push(finding("deadline.rolling", "warn", "Applications are rolling, so there is no single deadline."));
  }

  const explicit = Boolean(deadline.value) && deadline.kind === "explicit" && deadline.confidence !== "low";
  const expired = Boolean(deadline.value) && daysLeft !== null && daysLeft < 0;
  const closedLanguage = /applications? (are )?(now )?closed|no longer accepting/i.test(text);

  let score = 0;
  if (explicit) score += 0.45;
  else if (deadline.value) score += 0.15;
  if (deadline.value && daysLeft !== null && daysLeft >= 0) score += 0.35;
  if (deadline.value && opens.value && opens.value <= deadline.value) score += 0.1;
  if (daysLeft !== null && daysLeft >= 0 && daysLeft <= (ctx.config.closingSoonDays || 14)) score += 0.1;

  if (expired || closedLanguage) score = Math.min(score, 0.1);

  return moduleResult({
    id: "deadline",
    critical: true,
    findings,
    score,
    data: { deadline: deadline.value, opens: opens.value, daysLeft, today, expired },
  });
}
