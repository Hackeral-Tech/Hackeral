import type { MetadataRoute } from "next";
import { cities as seedCities, events as seedEvents, organizers as seedOrganizers } from "@/lib/events";
import { adminDb } from "@/lib/firebase/admin";

const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://hackeral.tech").replace(/\/$/, "");
const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const isProd = process.env.NODE_ENV === "production";

  let eventEntries: MetadataRoute.Sitemap = [];
  let cityEntries: MetadataRoute.Sitemap = [];
  let organiserEntries: MetadataRoute.Sitemap = [];

  const db = adminDb();
  if (db) {
    const snap = await db.collection("events").where("status", "==", "published").get();
    const events = snap.docs.map((d) => d.data());
    if (events.length) {
      eventEntries = events.map((e) => ({
        url: `${base}/event/${e.code}/`,
        lastModified: e.updatedAt ? new Date(e.updatedAt) : now,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      }));
      const cities = new Map<string, true>();
      const orgs = new Map<string, true>();
      for (const e of events) {
        if (e.city) cities.set(slugify(e.city), true);
        if (e.organizer?.slug) orgs.set(e.organizer.slug, true);
      }
      cityEntries = [...cities.keys()].map((slug) => ({
        url: `${base}/cities/${slug}/`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      }));
      organiserEntries = [...orgs.keys()].map((slug) => ({
        url: `${base}/organisers/${slug}/`,
        lastModified: now,
        changeFrequency: "monthly" as const,
        priority: 0.5,
      }));
    }
  } else if (!isProd) {
    eventEntries = seedEvents.map((e) => ({
      url: `${base}/event/${e.code}/`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));
    cityEntries = seedCities.map((c) => ({
      url: `${base}/cities/${c.slug}/`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));
    organiserEntries = seedOrganizers.map((o) => ({
      url: `${base}/organisers/${o.slug}/`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    }));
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
