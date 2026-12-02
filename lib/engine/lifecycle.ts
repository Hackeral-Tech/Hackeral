/* Application lifecycle, kept deliberately separate from how the record was published.
 *
 * A listing can be published and closed; it can be published and cancelled; it can be
 * retired and completed. Collapsing those two axes into one `status` field is how
 * directories end up showing an expired call as "open". */

import type { LifecycleStatus } from "./types";

export type LifecycleInput = {
  start: string | null;
  end: string | null;
  deadline: string | null;
  applicationOpens?: string | null;
  cancelled?: boolean;
};

export type LifecycleVerdict = {
  status: LifecycleStatus;
  label: string;
  /** True when a visitor could still apply today. */
  acceptingApplications: boolean;
  daysToDeadline: number | null;
};

const MS_DAY = 86_400_000;

function days(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / MS_DAY);
}

export function lifecycleFor(event: LifecycleInput, today: string, closingSoonDays = 14): LifecycleVerdict {
  const daysToDeadline = event.deadline ? days(today, event.deadline) : null;

  if (event.cancelled) {
    return { status: "cancelled", label: "Cancelled", acceptingApplications: false, daysToDeadline };
  }

  if (event.end && event.end < today) {
    return { status: "completed", label: "Completed", acceptingApplications: false, daysToDeadline };
  }

  if (event.start && event.end && event.start <= today && today <= event.end) {
    return { status: "ongoing", label: "Happening now", acceptingApplications: false, daysToDeadline };
  }

  if (event.deadline && event.deadline < today) {
    return { status: "closed", label: "Applications closed", acceptingApplications: false, daysToDeadline };
  }

  if (event.deadline) {
    if (daysToDeadline !== null && daysToDeadline <= closingSoonDays) {
      return {
        status: "closing_soon",
        label: `Closing in ${daysToDeadline} ${daysToDeadline === 1 ? "day" : "days"}`,
        acceptingApplications: true,
        daysToDeadline,
      };
    }
    return { status: "open", label: "Applications open", acceptingApplications: true, daysToDeadline };
  }

  if (event.applicationOpens && event.applicationOpens > today) {
    return { status: "upcoming", label: "Applications not open yet", acceptingApplications: false, daysToDeadline };
  }

  // No deadline stated: the call is live because we just verified it, but we cannot say
  // how long is left.
  return { status: "open", label: "Applications open", acceptingApplications: true, daysToDeadline };
}

/** The label the public directory already knows how to render. */
export function publicStateLabel(status: LifecycleStatus): string {
  switch (status) {
    case "upcoming":
      return "Upcoming";
    case "open":
      return "Applications open";
    case "closing_soon":
      return "Closing soon";
    case "closed":
      return "Applications closed";
    case "ongoing":
      return "Happening now";
    case "completed":
      return "Finished";
    case "cancelled":
      return "Cancelled";
    default:
      return "Open";
  }
}

/** Detect what changed between two snapshots of an opportunity, for the monitor. */
export type ChangeKind =
  | "deadline_extended"
  | "deadline_shortened"
  | "deadline_changed"
  | "application_closed"
  | "event_cancelled"
  | "application_link_broken"
  | "eligibility_changed"
  | "prize_changed"
  | "dates_changed"
  | "title_changed";

export type DetectedChange = {
  kind: ChangeKind;
  field: string;
  previous: string | null;
  current: string | null;
  message: string;
};

export type ComparableOpportunity = {
  title: string;
  deadline: string | null;
  start: string | null;
  end: string | null;
  prize: string | null;
  eligibility: string | null;
  applyUrl: string | null;
  cancellationStated?: boolean;
};

/** What the monitor reports to the founder. Only fields that changed are returned. */
export function diffOpportunity(
  previous: ComparableOpportunity,
  current: ComparableOpportunity,
): DetectedChange[] {
  const changes: DetectedChange[] = [];
  const same = (a: string | null, b: string | null) => (a ?? "") === (b ?? "");

  if (!same(previous.title, current.title) && current.title) {
    changes.push({
      kind: "title_changed",
      field: "title",
      previous: previous.title,
      current: current.title,
      message: `Title changed from "${previous.title}" to "${current.title}".`,
    });
  }

  if (!same(previous.deadline, current.deadline)) {
    const movedLater = previous.deadline && current.deadline ? current.deadline > previous.deadline : false;
    changes.push({
      kind: movedLater ? "deadline_extended" : previous.deadline && current.deadline ? "deadline_shortened" : "deadline_changed",
      field: "deadline",
      previous: previous.deadline,
      current: current.deadline,
      message: `Deadline moved from ${previous.deadline ?? "unstated"} to ${current.deadline ?? "unstated"}.`,
    });
  }

  if (!same(previous.start, current.start) || !same(previous.end, current.end)) {
    changes.push({
      kind: "dates_changed",
      field: "start",
      previous: previous.start,
      current: current.start,
      message: `Event dates changed from ${previous.start ?? "?"}–${previous.end ?? "?"} to ${current.start ?? "?"}–${current.end ?? "?"}.`,
    });
  }

  if (!same(previous.prize, current.prize)) {
    changes.push({
      kind: "prize_changed",
      field: "prize",
      previous: previous.prize,
      current: current.prize,
      message: `Prize changed from ${previous.prize ?? "unstated"} to ${current.prize ?? "unstated"}.`,
    });
  }

  if (!same(previous.eligibility, current.eligibility)) {
    changes.push({
      kind: "eligibility_changed",
      field: "eligibility",
      previous: previous.eligibility,
      current: current.eligibility,
      message: "Eligibility requirements changed.",
    });
  }

  if (current.cancellationStated) {
    changes.push({
      kind: "event_cancelled",
      field: "cancelled",
      previous: "false",
      current: "true",
      message: "The source page states the event has been cancelled.",
    });
  }

  return changes;
}
