import { slugify } from "./db";
import { adminDb } from "./firebase/admin";

export type NewEvent = {
  title: string;
  summary: string;
  city: string;
  state?: string;
  format: "in_person" | "remote" | "hybrid";
  venue?: string;
  start: string;
  end: string;
  deadline: string;
  prize?: string;
  teamMin?: number;
  teamMax?: number;
  eligibility?: string;
  applyUrl?: string;
  organizerName: string;
  organizerWebsite?: string;
  tracks: string[];
  source: string;
  sourceUrl?: string;
  coverUrl?: string;
  auto?: boolean;
  confidence?: number;
};

const FORMAT: Record<NewEvent["format"], string> = {
  in_person: "In person",
  remote: "Remote",
  hybrid: "Hybrid",
};

export async function createEventFromApproval(input: NewEvent) {
  const db = adminDb();
  if (!db) return { ok: false as const, error: "Firebase Admin is not configured." };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.start) || !/^\d{4}-\d{2}-\d{2}$/.test(input.end) || !/^\d{4}-\d{2}-\d{2}$/.test(input.deadline)) {
    return { ok: false as const, error: "Dates must be YYYY-MM-DD." };
  }

  let code = "";
  for (let i = 0; i < 8; i++) {
    const candidate = String(Math.floor(100000 + Math.random() * 900000));
    const found = await db.collection("events").where("code", "==", candidate).limit(1).get();
    if (found.empty) {
      code = candidate;
      break;
    }
  }
  if (!code) return { ok: false as const, error: "Could not allocate a code." };

  const now = new Date().toISOString();
  const teamMin = input.teamMin ?? 1;
  const teamMax = input.teamMax ?? 4;

  /* Remote calls do not have a Nigerian city; the directory says Remote so the location
     filter stays honest instead of leaking whatever placeholder the page used. */
  const remote = input.format === "remote";
  const city = remote ? "Remote" : input.city;
  const state = remote ? "Nigeria" : input.state || "Nigeria";

  await db.collection("events").add({
    code,
    slug: `${slugify(input.title)}-${code}`,
    title: input.title,
    titleLower: input.title.trim().toLowerCase(),
    summary: input.summary || input.title,
    description: input.summary ? [input.summary] : [],
    schedule: [],
    organizer: {
      slug: slugify(input.organizerName || "organiser"),
      name: input.organizerName || "Organiser",
      city,
      bio: "",
    },
    city,
    citySlug: slugify(city),
    state,
    country: "NG",
    format: FORMAT[input.format],
    venue: remote ? "Online" : input.venue || input.city,
    start: input.start,
    end: input.end,
    deadline: input.deadline,
    year: Number(input.start.slice(0, 4)),
    prize: input.prize || "Prize on request",
    teamSize: `${teamMin}–${teamMax}`,
    tracks: input.tracks.length ? input.tracks : ["Open"],
    eligibility: input.eligibility || "Open to builders in Nigeria.",
    applyUrl: input.applyUrl || "",
    coverUrl: input.coverUrl || null,
    status: "published",
    source: input.source,
    sourceUrl: input.sourceUrl || null,
    auto: input.auto ?? false,
    confidence: typeof input.confidence === "number" ? input.confidence : null,
    verifiedAt: input.auto ? now : null,
    createdAt: now,
    publishedAt: now,
    updatedAt: now,
  });

  return { ok: true as const, code };
}
