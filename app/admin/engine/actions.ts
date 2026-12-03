"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import {
  excludeSource,
  markDuplicateAsAdmin,
  publishCandidateAsAdmin,
  rejectCandidateAsAdmin,
  restoreCandidateAsAdmin,
} from "@/lib/engine/admin";
import { SCORE_CRITERIA, validateWeights } from "@/lib/engine/config";
import { runEngine, runProcessing } from "@/lib/engine/run";
import { getEngineConfig, saveEngineConfig } from "@/lib/engine/store";
import type { ScoreCriterion } from "@/lib/engine/types";

const BASE = "/admin/engine";

function actorName(profile: { email: string | null; fullName: string | null } | null): string {
  return profile?.email ?? profile?.fullName ?? "an admin";
}

export async function runEngineNow() {
  const { db } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);

  const result = await runEngine({ db, maxQueries: 4, maxCandidates: 6, timeBudgetMs: 45_000 });
  revalidatePath(BASE);

  /* One run cannot clear a backlog: the platform gives us 60 seconds and a candidate needs
   * a fetch, a model call and eight checks. Hand what is left to the chaining endpoint, so
   * a single click keeps going after this response is sent. */
  const pending = Number(result.counters.deferredForBudget ?? 0) + Number(result.counters.skippedClaimed ?? 0);
  const secret = process.env.CRON_SECRET;
  if (secret && pending > 0) {
    const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://hackeral.tech").replace(/\/$/, "");
    try {
      after(async () => {
        await fetch(`${base}/api/engine/extract/?limit=6&round=1`, {
          headers: { authorization: `Bearer ${secret}` },
          cache: "no-store",
        }).catch(() => undefined);
      });
    } catch {
      /* outside a request scope; the schedule will pick it up */
    }
  }

  const params = new URLSearchParams({
    done: `Engine run: discovered ${result.counters.newCandidates ?? 0}, examined ${result.counters.processed ?? 0}, published ${result.counters.published ?? 0}, quarantined ${result.counters.quarantined ?? 0}, rejected ${result.counters.rejected ?? 0}.${pending > 0 ? ` ${pending} still queued — draining in the background.` : ""}`,
  });
  redirect(`${BASE}?${params.toString()}`);
}

export async function recheckCandidate(formData: FormData) {
  const { db, profile } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);
  const id = String(formData.get("id") ?? "");
  if (!id) redirect(`${BASE}?error=missing`);

  const config = await getEngineConfig(db);
  const result = await runProcessing({ db, config, candidateIds: [id], maxCandidates: 1, timeBudgetMs: 40_000 });
  revalidatePath(`${BASE}/candidate/${id}`);

  const outcome = result.counters.published
    ? "published"
    : result.counters.rejected
      ? "rejected"
      : result.counters.quarantined
        ? "quarantined"
        : "unchanged";

  redirect(
    `${BASE}/candidate/${id}?done=${encodeURIComponent(`Rechecked by ${actorName(profile)}: ${outcome}.`)}`,
  );
}

export async function overridePublish(formData: FormData) {
  const { db, profile } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);
  const id = String(formData.get("id") ?? "");
  const config = await getEngineConfig(db);

  const result = await publishCandidateAsAdmin(db, id, actorName(profile), config);
  revalidatePath(BASE);
  revalidatePath("/hackathons");
  redirect(`${BASE}/candidate/${id}?done=${encodeURIComponent(result.message)}`);
}

export async function overrideReject(formData: FormData) {
  const { db, profile } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "");

  const result = await rejectCandidateAsAdmin(db, id, actorName(profile), reason);
  revalidatePath(BASE);
  redirect(`${BASE}/candidate/${id}?done=${encodeURIComponent(result.message)}`);
}

export async function overrideRestore(formData: FormData) {
  const { db, profile } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);
  const id = String(formData.get("id") ?? "");

  const result = await restoreCandidateAsAdmin(db, id, actorName(profile));
  revalidatePath(BASE);
  redirect(`${BASE}/candidate/${id}?done=${encodeURIComponent(result.message)}`);
}

export async function overrideDuplicate(formData: FormData) {
  const { db, profile } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);
  const id = String(formData.get("id") ?? "");
  const eventId = String(formData.get("eventId") ?? "");

  const result = await markDuplicateAsAdmin(db, id, eventId, actorName(profile));
  revalidatePath(BASE);
  redirect(`${BASE}/candidate/${id}?done=${encodeURIComponent(result.message)}`);
}

export async function excludeDomain(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);
  const domain = String(formData.get("domain") ?? "");
  const config = await getEngineConfig(db);

  const result = await excludeSource(db, domain, config);
  revalidatePath(BASE);
  redirect(`${BASE}?tab=sources&done=${encodeURIComponent(result.message)}`);
}

export async function saveEngineSettings(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) redirect(`${BASE}?error=db`);

  const publishThreshold = Number(formData.get("publishThreshold"));
  const reviewThreshold = Number(formData.get("reviewThreshold"));
  const autoPublish = formData.get("autoPublish") === "on";

  const weights = {} as Record<ScoreCriterion, number>;
  for (const criterion of SCORE_CRITERIA) {
    weights[criterion] = Number(formData.get(`weight_${criterion}`) ?? 0);
  }

  const check = validateWeights(weights);
  if (!check.ok) {
    redirect(`${BASE}?tab=config&error=${encodeURIComponent(check.message)}`);
  }
  if (Number.isFinite(publishThreshold) && Number.isFinite(reviewThreshold) && reviewThreshold > publishThreshold) {
    redirect(`${BASE}?tab=config&error=${encodeURIComponent("The review threshold cannot be above the publish threshold.")}`);
  }

  const excluded = String(formData.get("excludedDomains") ?? "")
    .split(/[\s,]+/)
    .map((domain) => domain.trim().toLowerCase())
    .filter(Boolean);

  await saveEngineConfig(db, {
    publishThreshold,
    reviewThreshold,
    autoPublish,
    weights,
    excludedDomains: excluded,
    maxQueriesPerRun: Number(formData.get("maxQueriesPerRun")) || undefined,
    maxCandidatesPerRun: Number(formData.get("maxCandidatesPerRun")) || undefined,
  });

  revalidatePath(BASE);
  redirect(`${BASE}?tab=config&done=${encodeURIComponent("Engine configuration saved.")}`);
}
