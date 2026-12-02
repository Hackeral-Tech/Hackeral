"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createEventFromApproval } from "@/lib/admin-events";
import { sendEmail } from "@/lib/email";
import { extractEventFromUrl, ingestedSchema } from "@/lib/ingest";

const idOf = (formData: FormData) => String(formData.get("id") ?? "");

const formatOf = (value: unknown) =>
  value === "Remote" || value === "remote" ? "remote" : value === "Hybrid" || value === "hybrid" ? "hybrid" : "in_person";

async function markApproved(code: string, userId: string) {
  const { adminDb } = await import("@/lib/firebase/admin");
  const db = adminDb();
  if (!db) return;
  const snap = await db.collection("events").where("code", "==", code).limit(1).get();
  if (!snap.empty) await snap.docs[0].ref.update({ approvedBy: userId });
}

export async function approveSubmission(formData: FormData) {
  const { db, user } = await requireAdmin();
  if (!db || !user) return;
  const id = idOf(formData);

  const doc = await db.collection("submissions").doc(id).get();
  if (!doc.exists) redirect("/admin?error=missing");
  const sub = doc.data()!;
  const p = (sub.payload ?? {}) as Record<string, string>;

  const result = await createEventFromApproval({
    title: p.hackathon,
    summary: p.notes || `${p.hackathon} in ${p.city}.`,
    city: p.city,
    format: formatOf(p.format),
    start: p.start,
    end: p.end,
    deadline: p.deadline,
    eligibility: p.notes || undefined,
    applyUrl: p.link,
    organizerName: sub.organiserName,
    tracks: [],
    source: "submission",
  });

  if (!result.ok) redirect(`/admin?error=${encodeURIComponent(result.error)}`);

  await doc.ref.update({
    status: "approved",
    reviewerId: user.uid,
    reviewedAt: new Date().toISOString(),
  });
  await markApproved(result.code, user.uid);

  await sendEmail({
    to: sub.email,
    subject: `${p.hackathon} is live on Hackeral`,
    html: `<div style="font-family:system-ui,sans-serif;background:#0f0f0f;color:#f4f1e8;padding:32px"><h1 style="font-size:24px">Your call is live</h1><p style="color:#c9cdc5">${p.hackathon} is now in the Hackeral directory.</p><p><a style="color:#dafa9c" href="${process.env.NEXT_PUBLIC_SITE_URL ?? "https://hackeral.tech"}/event/${result.code}">Open the listing</a></p></div>`,
  });

  revalidatePath("/admin");
  revalidatePath("/hackathons");
  redirect(`/admin?approved=${result.code}`);
}

export async function rejectSubmission(formData: FormData) {
  const { db, user } = await requireAdmin();
  if (!db || !user) return;
  await db.collection("submissions").doc(idOf(formData)).update({
    status: "rejected",
    reviewerId: user.uid,
    reviewedAt: new Date().toISOString(),
  });
  revalidatePath("/admin");
  redirect("/admin?rejected=1");
}

export async function ingestUrl(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) return;

  const parsedUrl = z.string().url().safeParse(String(formData.get("url") ?? ""));
  if (!parsedUrl.success) redirect("/admin?error=url");

  const parsed = await extractEventFromUrl(parsedUrl.data);
  if (!parsed) redirect("/admin?error=extract");

  const duplicate = await db.collection("ingestionItems").where("url", "==", parsedUrl.data).limit(1).get();
  if (!duplicate.empty) redirect("/admin?error=duplicate");

  await db.collection("ingestionItems").add({
    source: "web",
    url: parsedUrl.data,
    parsed,
    confidence: parsed.confidence,
    status: "new",
    createdAt: new Date().toISOString(),
  });

  revalidatePath("/admin");
  redirect("/admin?queued=1");
}

export async function approveIngestion(formData: FormData) {
  const { db, user } = await requireAdmin();
  if (!db || !user) return;
  const id = idOf(formData);

  const doc = await db.collection("ingestionItems").doc(id).get();
  if (!doc.exists) redirect("/admin?error=missing");
  const item = doc.data()!;

  const checked = ingestedSchema.safeParse(item.parsed);
  if (!checked.success) redirect("/admin?error=parsed");
  const p = checked.data;

  const result = await createEventFromApproval({
    title: p.title,
    summary: p.summary,
    city: p.city,
    state: p.state,
    format: p.format,
    venue: p.venue,
    start: p.start,
    end: p.end,
    deadline: p.deadline,
    prize: p.prize,
    teamMin: p.teamMin,
    teamMax: p.teamMax,
    eligibility: p.eligibility,
    applyUrl: p.applyUrl || item.url,
    organizerName: p.organizerName || "Organiser",
    tracks: p.tracks,
    source: "ingestion",
    sourceUrl: item.url ?? undefined,
  });

  if (!result.ok) redirect(`/admin?error=${encodeURIComponent(result.error)}`);

  await doc.ref.update({
    status: "approved",
    eventCode: result.code,
    reviewerId: user.uid,
    reviewedAt: new Date().toISOString(),
  });
  await markApproved(result.code, user.uid);

  revalidatePath("/admin");
  revalidatePath("/hackathons");
  redirect(`/admin?approved=${result.code}`);
}

export async function rejectIngestion(formData: FormData) {
  const { db, user } = await requireAdmin();
  if (!db || !user) return;
  await db.collection("ingestionItems").doc(idOf(formData)).update({
    status: "rejected",
    reviewerId: user.uid,
    reviewedAt: new Date().toISOString(),
  });
  revalidatePath("/admin");
  redirect("/admin?rejected=1");
}
