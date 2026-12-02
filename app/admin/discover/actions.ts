"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { discover, discoveryConfigured } from "@/lib/discovery";
import { extractEventFromUrl } from "@/lib/ingest";

export async function runDiscovery(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) return;

  const query = String(formData.get("query") ?? "").trim().slice(0, 200);
  if (query.length < 3) redirect("/admin/discover?error=query");
  if (!discoveryConfigured()) redirect("/admin/discover?error=providers");

  const candidates = await discover(query);
  if (!candidates.length) redirect("/admin/discover?error=empty");

  const batch = db.batch();
  for (const c of candidates) {
    const existing = await db.collection("discoveryCandidates").where("url", "==", c.url).limit(1).get();
    if (!existing.empty) continue;
    const ref = db.collection("discoveryCandidates").doc();
    batch.set(ref, {
      url: c.url,
      title: c.title,
      snippet: c.snippet,
      domain: (() => {
        try {
          return new URL(c.url).hostname.replace(/^www\./, "");
        } catch {
          return null;
        }
      })(),
      provider: c.provider,
      query,
      score: (c as { score?: number }).score ?? 0,
      status: "new",
      createdAt: new Date().toISOString(),
    });
  }
  await batch.commit();

  revalidatePath("/admin/discover");
  redirect(`/admin/discover?found=${candidates.length}`);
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
