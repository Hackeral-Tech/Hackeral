import type { Hackathon, Organizer } from "./events";
import { isDate } from "./events";
import { stateFor } from "./nigeria-states";
import { adminDb } from "./firebase/admin";

export type City = { slug: string; name: string; state: string };
export type SavedEvent = { stage: string; notes: string | null; updatedAt: string; event: Hackathon };
export type Draft = {
  id: string;
  eventId: string | null;
  title: string;
  summary: string | null;
  repoUrl: string | null;
  demoUrl: string | null;
  writeup: string | null;
  status: "draft" | "ready" | "submitted";
  updatedAt: string;
};
export type PrepTask = { id: string; eventId: string; label: string; done: boolean; position: number };

export const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapEventDoc(id: string, data: any): Hackathon {
  return {
    id,
    slug: data.slug,
    code: data.code,
    title: data.title,
    summary: data.summary ?? "",
    description: Array.isArray(data.description) ? data.description : [],
    city: data.city,
    citySlug: data.citySlug ?? slugify(data.city ?? ""),
    state: data.state ?? "Nigeria",
    format: data.format ?? "In person",
    venue: data.venue ?? data.city ?? "",
    start: data.start,
    end: data.end,
    deadline: data.deadline,
    prize: data.prize ?? "Prize on request",
    teamSize: data.teamSize ?? "1–4",
    tracks: Array.isArray(data.tracks) ? data.tracks : ["Open"],
    eligibility: data.eligibility ?? "Open to builders in Nigeria.",
    organizer: data.organizer ?? { slug: "organiser", name: "Organiser", city: data.city, bio: "" },
    schedule: Array.isArray(data.schedule) ? data.schedule : [],
    applyUrl: data.applyUrl || data.sourceUrl || "",
    createdAt: data.createdAt ?? "",
    publishedAt: data.publishedAt ?? "",
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function listEvents(): Promise<Hackathon[]> {
  const db = adminDb();
  if (!db) return [];

  try {
    const snap = await db.collection("events").where("status", "==", "published").get();
    if (snap.empty) return [];
    return snap.docs
      .map((doc) => mapEventDoc(doc.id, doc.data()))
      /* A listing without real dates cannot be shown honestly — it cannot be sorted, and
       * "closes in 0 days" would be a lie. Drop it rather than crash the page. */
      .filter((event) => isDate(event.start) && isDate(event.end) && isDate(event.deadline))
      /* In-person only, and it has to be in Nigeria: the directory is for events you can
       * walk into, not a global calendar. A listing whose state is not one of ours (Santa
       * Clara, say) never reaches the page even if it was published before the rule. */
      .filter((event) => event.format !== "Remote")
      .filter((event) => stateFor(event.city, event.state) !== null || /nigeria/i.test(event.state))
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
  } catch {
    return [];
  }
}

export async function getEventByCode(code: string): Promise<Hackathon | undefined> {
  const db = adminDb();
  if (db) {
    try {
      const snap = await db
        .collection("events")
        .where("code", "==", code)
        .where("status", "==", "published")
        .limit(1)
        .get();
      if (!snap.empty) {
        const event = mapEventDoc(snap.docs[0].id, snap.docs[0].data());
        /* The directory is in-person and Nigerian only, so a direct link to anything else
         * behaves exactly as if it did not exist. */
        const inNigeria = stateFor(event.city, event.state) !== null || /nigeria/i.test(event.state);
        return event.format === "Remote" || !inNigeria ? undefined : event;
      }
    } catch {
      /* fall through */
    }
  }
  return undefined;
}

export async function getEventIdByCode(code: string): Promise<string | null> {
  const db = adminDb();
  if (!db) return null;
  const snap = await db.collection("events").where("code", "==", code).limit(1).get();
  return snap.empty ? null : snap.docs[0].id;
}

export async function listCities(): Promise<City[]> {
  const events = await listEvents();
  const seen = new Map<string, City>();
  for (const e of events) {
    if (!seen.has(e.citySlug)) seen.set(e.citySlug, { slug: e.citySlug, name: e.city, state: e.state });
  }
  if (!seen.size) return [];
  return [...seen.values()];
}

export async function getCity(slug: string): Promise<City | undefined> {
  return (await listCities()).find((c) => c.slug === slug);
}

export async function listOrganizers(): Promise<Organizer[]> {
  const events = await listEvents();
  const seen = new Map<string, Organizer>();
  for (const e of events) seen.set(e.organizer.slug, e.organizer);
  if (!seen.size) return [];
  return [...seen.values()];
}

export async function getOrganizer(slug: string): Promise<Organizer | undefined> {
  return (await listOrganizers()).find((o) => o.slug === slug);
}

export async function eventsByCity(slug: string): Promise<Hackathon[]> {
  return (await listEvents()).filter((e) => e.citySlug === slug);
}

export async function eventsByOrganizer(slug: string): Promise<Hackathon[]> {
  return (await listEvents()).filter((e) => e.organizer.slug === slug);
}

export async function getSavedEvents(userId: string): Promise<SavedEvent[]> {
  const db = adminDb();
  if (!db) return [];
  const snap = await db.collection("savedEvents").where("userId", "==", userId).get();
  const rows = await Promise.all(
    snap.docs.map(async (doc) => {
      const data = doc.data();
      const event = data.eventId ? await db.collection("events").doc(data.eventId).get() : null;
      if (!event?.exists) return null;
      return {
        stage: data.stage ?? "interested",
        notes: data.notes ?? null,
        updatedAt: data.updatedAt ?? "",
        event: mapEventDoc(event.id, event.data()),
      };
    }),
  );
  return rows.filter(Boolean) as SavedEvent[];
}

export async function getSavedEvent(userId: string, eventId: string) {
  const db = adminDb();
  if (!db) return null;
  const snap = await db.collection("savedEvents").doc(`${userId}_${eventId}`).get();
  return snap.exists ? (snap.data() as { stage: string; notes: string | null }) : null;
}

export async function getPrepTasks(userId: string): Promise<PrepTask[]> {
  const db = adminDb();
  if (!db) return [];
  const snap = await db.collection("prepTasks").where("userId", "==", userId).get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      eventId: d.eventId,
      label: d.label,
      done: Boolean(d.done),
      position: Number(d.position ?? 0),
    };
  }).sort((a, b) => a.position - b.position);
}

export async function getDrafts(userId: string): Promise<Draft[]> {
  const db = adminDb();
  if (!db) return [];
  const snap = await db.collection("drafts").where("userId", "==", userId).get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      eventId: d.eventId ?? null,
      title: d.title,
      summary: d.summary ?? null,
      repoUrl: d.repoUrl ?? null,
      demoUrl: d.demoUrl ?? null,
      writeup: d.writeup ?? null,
      status: d.status ?? "draft",
      updatedAt: d.updatedAt ?? "",
    };
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDraft(userId: string, id: string): Promise<Draft | undefined> {
  const db = adminDb();
  if (!db) return undefined;
  const snap = await db.collection("drafts").doc(id).get();
  if (!snap.exists) return undefined;
  const d = snap.data()!;
  if (d.userId !== userId) return undefined;
  return {
    id: snap.id,
    eventId: d.eventId ?? null,
    title: d.title,
    summary: d.summary ?? null,
    repoUrl: d.repoUrl ?? null,
    demoUrl: d.demoUrl ?? null,
    writeup: d.writeup ?? null,
    status: d.status ?? "draft",
    updatedAt: d.updatedAt ?? "",
  };
}

export async function searchEvents(filters: {
  q?: string;
  city?: string;
  track?: string;
  format?: string;
  year?: number;
}): Promise<Hackathon[]> {
  let events = await listEvents();
  const q = filters.q?.trim().toLowerCase();
  if (q) {
    events = events.filter((e) =>
      [e.title, e.city, e.state, e.summary, e.organizer.name, ...e.tracks]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }
  if (filters.city) events = events.filter((e) => e.city.toLowerCase() === filters.city!.toLowerCase());
  if (filters.track)
    events = events.filter((e) => e.tracks.some((t) => t.toLowerCase() === filters.track!.toLowerCase()));
  if (filters.format)
    events = events.filter((e) => e.format.toLowerCase().replace(" ", "_") === filters.format);
  if (filters.year) events = events.filter((e) => Number(e.start.slice(0, 4)) === filters.year);
  return events.sort((a, b) => a.deadline.localeCompare(b.deadline));
}
