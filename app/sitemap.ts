import type { MetadataRoute } from "next";
import { adminDb } from "@/lib/firebase/admin";
import { stateFor } from "@/lib/nigeria-states";

const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://hackeral.tech").replace(/\/$/, "");
const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const dynamic = "force-dynamic";

/** Only what is published. An empty directory produces a short, honest sitemap rather than
 *  a list of placeholder events that would 404. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  let eventEntries: MetadataRoute.Sitemap = [];
  let cityEntries: MetadataRoute.Sitemap = [];
  let organiserEntries: MetadataRoute.Sitemap = [];

  const db = adminDb();
  if (db) {
    try {
      const snap = await db.collection("events").where("status", "==", "published").get();
      /* The sitemap must list exactly what the site serves: in-person Nigerian calls with
       * real dates. A URL in the sitemap that 404s is worse than a missing one. */
      const events = snap.docs
        .map((doc) => doc.data())
        .filter((event) => event.format && event.format !== "Remote")
        .filter((event) => stateFor(String(event.city ?? ""), String(event.state ?? "")) !== null || /nigeria/i.test(String(event.state ?? "")))
        .filter(
          (event) =>
            /^\d{4}-\d{2}-\d{2}$/.test(String(event.start ?? "")) &&
            /^\d{4}-\d{2}-\d{2}$/.test(String(event.end ?? "")) &&
            /^\d{4}-\d{2}-\d{2}$/.test(String(event.deadline ?? "")),
        );

      if (events.length) {
        eventEntries = events.map((event) => ({
          url: `${base}/event/${event.code}/`,
          lastModified: event.updatedAt ? new Date(event.updatedAt) : now,
          changeFrequency: "weekly" as const,
          priority: 0.8,
        }));

        const cities = new Map<string, true>();
        const organisers = new Map<string, true>();
        for (const event of events) {
          if (event.city) cities.set(slugify(event.city), true);
          if (event.organizer?.slug) organisers.set(event.organizer.slug, true);
        }

        cityEntries = [...cities.keys()].map((slug) => ({
          url: `${base}/cities/${slug}/`,
          lastModified: now,
          changeFrequency: "weekly" as const,
          priority: 0.7,
        }));

        organiserEntries = [...organisers.keys()].map((slug) => ({
          url: `${base}/organisers/${slug}/`,
          lastModified: now,
          changeFrequency: "monthly" as const,
          priority: 0.5,
        }));
      }
    } catch {
      /* an unreachable database must not break the sitemap */
    }
  }

  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/hackathons/`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...eventEntries,
    ...cityEntries,
    ...organiserEntries,
    { url: `${base}/submit/`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];
}
