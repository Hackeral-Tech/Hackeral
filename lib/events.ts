/* The directory's vocabulary: what a listing is, and how its dates are written.
 *
 * This file holds no records. Every opportunity comes from Firestore (written by the
 * organiser form, a review action, or the engine), so a fresh install is genuinely empty
 * until something real is published. */

export type Organizer = {
  slug: string;
  name: string;
  city: string;
  bio: string;
};

export type ScheduleDay = {
  label: string;
  detail: string;
};

export type Hackathon = {
  id?: string;
  slug: string;
  code: string;
  title: string;
  summary: string;
  description: string[];
  city: string;
  citySlug: string;
  state: string;
  format: "In person" | "Remote" | "Hybrid";
  venue: string;
  start: string;
  end: string;
  deadline: string;
  prize: string;
  teamSize: string;
  tracks: string[];
  eligibility: string;
  organizer: Organizer;
  schedule: ScheduleDay[];
  applyUrl?: string;
  coverUrl?: string | null;
  /** A sample listing, shown while the engine fills the directory. */
  sample?: boolean;
  createdAt?: string;
  publishedAt?: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A date that is not a real yyyy-mm-dd sorts to the epoch instead of throwing. One
 *  malformed record must never be able to take the directory down. */
export function isDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function parts(iso: string) {
  const safe = isDate(iso) ? iso : "1970-01-01";
  const [y, m, d] = safe.split("-").map(Number);
  return { y, m: MONTHS[m - 1], d: String(d).padStart(2, "0") };
}

export function shortDate(iso: string) {
  const p = parts(iso);
  return `${p.d} ${p.m}`;
}

export function longDate(iso: string) {
  const p = parts(iso);
  return `${p.d} ${p.m} ${p.y}`;
}

export function dateRange(start: string, end: string) {
  const a = parts(start);
  const b = parts(end);
  if (a.m === b.m) return `${a.d}–${b.d} ${b.m}`;
  return `${a.d} ${a.m} – ${b.d} ${b.m}`;
}

export function durationLabel(start: string, end: string) {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  if (days === 1) return "1 day";
  return `${days} days`;
}

export const eventPath = (event: Pick<Hackathon, "code">) => `/event/${event.code}`;

export type EventState = {
  kind: "open" | "closing" | "live" | "closed" | "finished";
  label: string;
  short: string;
};

/** The listing's state from its dates alone. Application state is derived, never stored
 *  as the publication status — a published listing is not necessarily still open. */
export function eventState(event: Hackathon, now: Date = new Date()): EventState {
  if (!isDate(event.deadline) || !isDate(event.start) || !isDate(event.end)) {
    return { kind: "open", label: "Applications open", short: "Open" };
  }
  const deadline = new Date(`${event.deadline}T23:59:59+01:00`);
  const start = new Date(`${event.start}T00:00:00+01:00`);
  const end = new Date(`${event.end}T23:59:59+01:00`);
  if (now > end) return { kind: "finished", label: "Finished", short: "Finished" };
  if (now >= start) return { kind: "live", label: "Happening now", short: "Live" };
  if (now > deadline) return { kind: "closed", label: "Applications closed", short: "Closed" };
  const days = Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
  if (days <= 14)
    return {
      kind: "closing",
      label: `Closing in ${days} ${days === 1 ? "day" : "days"}`,
      short: "Closing soon",
    };
  return { kind: "open", label: "Applications open", short: "Open" };
}
