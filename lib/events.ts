/* The directory's one source of truth for now.
   When the database lands, these types stay and this file becomes the seed. */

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
  createdAt?: string;
  publishedAt?: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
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

export const organizers: Organizer[] = [
  {
    slug: "yaba-builders",
    name: "Yaba Builders",
    city: "Lagos",
    bio: "A Lagos collective running build weekends for early-stage teams.",
  },
  {
    slug: "kano-agri-lab",
    name: "Kano Agri Lab",
    city: "Kano",
    bio: "An agriculture research lab that takes products from field trials to demo day.",
  },
  {
    slug: "abuja-health-collective",
    name: "Abuja Health Collective",
    city: "Abuja",
    bio: "Clinicians and engineers working on access, records and referral tools.",
  },
  {
    slug: "ph-energy-network",
    name: "PH Energy Network",
    city: "Port Harcourt",
    bio: "A Port Harcourt meetup for grid, metering and off-grid builders.",
  },
  {
    slug: "open-source-nigeria",
    name: "Open Source Nigeria",
    city: "Remote",
    bio: "Maintainers who run remote sprints on Nigerian open-source projects.",
  },
];

const bySlug = (slug: string) => organizers.find((o) => o.slug === slug)!;

export const events: Hackathon[] = [
  {
    slug: "lagos-build-weekend",
    code: "402917",
    title: "Lagos Build Weekend",
    summary: "48 hours to build a payments or identity product for the Nigerian market.",
    description: [
      "A weekend build for teams working on payments, identity and the rails underneath them. You arrive with a team and leave with a working demo.",
      "Judges score the demo, the problem and how far the product could run after Sunday. The venue stays open through the night.",
    ],
    city: "Lagos",
    citySlug: "lagos",
    state: "Lagos",
    format: "In person",
    venue: "Yaba, Lagos",
    start: "2027-02-12",
    end: "2027-02-14",
    deadline: "2027-01-22",
    prize: "₦2,500,000",
    teamSize: "2–4",
    tracks: ["Fintech", "Payments", "Identity"],
    eligibility: "Students, graduates and early-career builders.",
    organizer: bySlug("yaba-builders"),
    schedule: [
      { label: "Fri 12 Feb", detail: "Check-in at 17:00. Brief and team confirmations at 18:30." },
      { label: "Sat 13 Feb", detail: "Build day. Mentors on the floor from 10:00 to 16:00." },
      { label: "Sun 14 Feb", detail: "Submissions at 12:00. Demos and judging from 15:00." },
    ],
  },
  {
    slug: "kano-agri-code",
    code: "581204",
    title: "Kano Agri Code",
    summary: "36 hours on yield, storage and the last mile between farm and market.",
    description: [
      "A build for teams working on agriculture: yield models, cold storage, aggregation and the logistics between farm and market.",
      "Open data and field notes from the host lab are available at kick-off. Teams keep what they build.",
    ],
    city: "Kano",
    citySlug: "kano",
    state: "Kano",
    format: "In person",
    venue: "Nassarawa GRA, Kano",
    start: "2027-02-20",
    end: "2027-02-21",
    deadline: "2027-01-29",
    prize: "₦1,800,000",
    teamSize: "2–5",
    tracks: ["Agriculture", "Data", "Logistics"],
    eligibility: "Open to builders based in Nigeria. Teams of two or more.",
    organizer: bySlug("kano-agri-lab"),
    schedule: [
      { label: "Sat 20 Feb", detail: "Kick-off at 09:00. Field data walkthrough at 10:00." },
      { label: "Sun 21 Feb", detail: "Submissions at 13:00. Demos at 16:00." },
    ],
  },
  {
    slug: "abuja-health-hack",
    code: "736450",
    title: "Abuja Health Hack",
    summary: "Three days on patient records, referrals and access to care.",
    description: [
      "A three-day hack for clinicians, designers and engineers working on records, referrals and access to care.",
      "Teams work with anonymised patient journeys and a referral brief. A clinician sits with every team on day two.",
    ],
    city: "Abuja",
    citySlug: "abuja",
    state: "FCT",
    format: "In person",
    venue: "Wuse II, Abuja",
    start: "2027-02-26",
    end: "2027-02-28",
    deadline: "2027-02-05",
    prize: "₦3,000,000",
    teamSize: "3–5",
    tracks: ["Health", "Access", "Records"],
    eligibility: "Clinicians, students and builders. At least one clinician per team.",
    organizer: bySlug("abuja-health-collective"),
    schedule: [
      { label: "Fri 26 Feb", detail: "Brief at 16:00. Clinical walkthrough at 17:00." },
      { label: "Sat 27 Feb", detail: "Build day with clinician office hours." },
      { label: "Sun 28 Feb", detail: "Submissions at 11:00. Judging at 14:00." },
    ],
  },
  {
    slug: "energy-sprint",
    code: "629183",
    title: "Energy Sprint",
    summary: "48 hours on metering, outages and the grid people actually use.",
    description: [
      "A sprint for teams working on metering, outage reporting and off-grid payments.",
      "The host network shares live feeder data for the weekend. Hardware teams can bring a device.",
    ],
    city: "Port Harcourt",
    citySlug: "port-harcourt",
    state: "Rivers",
    format: "In person",
    venue: "GRA Phase 2, Port Harcourt",
    start: "2027-03-05",
    end: "2027-03-07",
    deadline: "2027-02-12",
    prize: "₦2,000,000",
    teamSize: "2–4",
    tracks: ["Energy", "Grid", "Metering"],
    eligibility: "Builders and engineers working in Nigeria.",
    organizer: bySlug("ph-energy-network"),
    schedule: [
      { label: "Fri 5 Mar", detail: "Brief at 17:00. Feeder data walkthrough at 18:00." },
      { label: "Sat 6 Mar", detail: "Build day. Hardware bench open all day." },
      { label: "Sun 7 Mar", detail: "Submissions at 12:00. Demos at 15:00." },
    ],
  },
  {
    slug: "open-source-sprint",
    code: "318775",
    title: "Open Source Sprint",
    summary: "Eight days on Nigerian open-source projects that need maintainers.",
    description: [
      "A remote sprint on open-source projects built in Nigeria: tooling, documentation and the unglamorous work that keeps a project alive.",
      "Pick an issue, pair with a maintainer, and ship a pull request by the end of the week.",
    ],
    city: "Remote",
    citySlug: "remote",
    state: "Nigeria",
    format: "Remote",
    venue: "Online",
    start: "2027-03-12",
    end: "2027-03-19",
    deadline: "2027-02-26",
    prize: "₦1,000,000",
    teamSize: "1–3",
    tracks: ["Open source", "Tooling", "Docs"],
    eligibility: "Anyone in Nigeria with a GitHub account.",
    organizer: bySlug("open-source-nigeria"),
    schedule: [
      { label: "Fri 12 Mar", detail: "Projects and issues published at 12:00." },
      { label: "Midweek", detail: "Maintainer office hours on the community call." },
      { label: "Fri 19 Mar", detail: "Pull requests close at 18:00." },
    ],
  },
];

export const cities = [
  { slug: "lagos", name: "Lagos", state: "Lagos" },
  { slug: "abuja", name: "Abuja", state: "FCT" },
  { slug: "kano", name: "Kano", state: "Kano" },
  { slug: "port-harcourt", name: "Port Harcourt", state: "Rivers" },
  { slug: "remote", name: "Remote", state: "Nigeria" },
];

export const allTracks = Array.from(new Set(events.flatMap((e) => e.tracks))).sort();

export const getEvent = (slug: string) => events.find((e) => e.slug === slug);

export const getEventByCode = (code: string) => events.find((e) => e.code === code);

export const eventPath = (e: Pick<Hackathon, "code">) => `/event/${e.code}`;

export type EventState = {
  kind: "open" | "closing" | "live" | "closed" | "finished";
  label: string;
  short: string;
};

/** The listing's state from its dates. (Static export bakes this at build;
 *  the database will compute it on read.) */
export function eventState(event: Hackathon, now: Date = new Date()): EventState {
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

export const getCity = (slug: string) => cities.find((c) => c.slug === slug);

export const getOrganizer = (slug: string) => organizers.find((o) => o.slug === slug);

export const eventsByCity = (slug: string) => events.filter((e) => e.citySlug === slug);

export const eventsByOrganizer = (slug: string) => events.filter((e) => e.organizer.slug === slug);
