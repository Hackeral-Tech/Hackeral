"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Firestore } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth";
import { discover, discoverMany, discoveryConfigured, withoutYears, type Candidate } from "@/lib/discovery";
import { extractEventFromUrl } from "@/lib/ingest";

const MAX_SWEEP_QUERIES = 6;

const domainOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};

/** Write new candidates once. The URL is the identity; a page found by three queries is one row. */
async function saveCandidates(db: Firestore, candidates: Candidate[], queries: string[]) {
  const batch = db.batch();
  let saved = 0;

  for (const candidate of candidates) {
    const existing = await db.collection("discoveryCandidates").where("url", "==", candidate.url).limit(1).get();
    if (!existing.empty) continue;

    const ref = db.collection("discoveryCandidates").doc();
    batch.set(ref, {
      url: candidate.url,
      title: candidate.title,
      snippet: candidate.snippet,
      domain: domainOf(candidate.url),
      provider: candidate.provider,
      query: queries[0] ?? "",
      queries: Array.isArray((candidate as { queries?: string[] }).queries)
        ? (candidate as { queries?: string[] }).queries
        : queries,
      score: candidate.score ?? 0,
      status: "new",
      createdAt: new Date().toISOString(),
    });
    saved += 1;
  }

  await batch.commit();
  return saved;
}

export async function runDiscovery(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) return;

  const query = withoutYears(String(formData.get("query") ?? "")).slice(0, 200);
  if (query.length < 3) redirect("/admin/discover?error=query");
  if (!discoveryConfigured()) redirect("/admin/discover?error=providers");

  const candidates = await discover(query);
  if (!candidates.length) redirect("/admin/discover?error=empty");

  const saved = await saveCandidates(db, candidates, [query]);

  revalidatePath("/admin/discover");
  redirect(`/admin/discover?found=${candidates.length}&saved=${saved}`);
}

/** The broad sweep: run the timeless plan (core, deadline, city, platform) in one pass,
 *  keep everything that came back, and let the directory filters decide what to show. */
export async function runSweep(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) return;
  if (!discoveryConfigured()) redirect("/admin/discover?error=providers");

  const queries = [...new Set(formData.getAll("queries").map((v) => withoutYears(String(v))))]
    .filter((q) => q.length >= 3)
    .slice(0, MAX_SWEEP_QUERIES);

  if (!queries.length) redirect("/admin/discover?error=query");

  const candidates = await discoverMany(queries, MAX_SWEEP_QUERIES);
  if (!candidates.length) redirect(`/admin/discover?error=empty&sweep=${queries.length}`);

  const saved = await saveCandidates(db, candidates, queries);

  revalidatePath("/admin/discover");
  redirect(`/admin/discover?found=${candidates.length}&saved=${saved}&sweep=${queries.length}`);
}

export async function queueCandidate(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) return;
  const id = String(formData.get("id") ?? "");

  const doc = await db.collection("discoveryCandidates").doc(id).get();
  if (!doc.exists) redirect("/admin/discover?error=missing");
  const candidate = doc.data()!;

  const parsed = await extractEventFromUrl(candidate.url);
  if (!parsed) redirect("/admin/discover?error=extract");

  const duplicate = await db.collection("ingestionItems").where("url", "==", candidate.url).limit(1).get();
  if (!duplicate.empty) redirect("/admin/discover?error=duplicate");

  await db.collection("ingestionItems").add({
    source: candidate.provider ?? "web",
    url: candidate.url,
    parsed,
    confidence: parsed.confidence,
    status: "new",
    createdAt: new Date().toISOString(),
  });
  await doc.ref.update({ status: "queued" });

  revalidatePath("/admin/discover");
  revalidatePath("/admin");
  redirect("/admin/discover?queued=1");
}

export async function ignoreCandidate(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) return;
  await db.collection("discoveryCandidates").doc(String(formData.get("id") ?? "")).update({ status: "ignored" });
  revalidatePath("/admin/discover");
}
