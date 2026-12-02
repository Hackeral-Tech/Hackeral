"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";

export async function approveEvent(formData: FormData) {
  const { db, user } = await requireAdmin();
  if (!db || !user) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  await db.collection("events").doc(id).update({
    status: "published",
    publishedAt: new Date().toISOString(),
    approvedBy: user.uid,
    updatedAt: new Date().toISOString(),
  });

  revalidatePath("/admin/events");
  revalidatePath("/admin");
  revalidatePath("/hackathons");
  revalidatePath("/");
}

export async function archiveEvent(formData: FormData) {
  const { db } = await requireAdmin();
  if (!db) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  await db.collection("events").doc(id).update({
    status: "archived",
    updatedAt: new Date().toISOString(),
  });
  revalidatePath("/admin/events");
  revalidatePath("/admin");
  revalidatePath("/hackathons");
}

export async function setCover(eventId: string, url: string) {
  const { db } = await requireAdmin();
  if (!db) return { ok: false as const, error: "Firebase is not configured." };
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("protocol");
  } catch {
    return { ok: false as const, error: "That image URL is not valid." };
  }
  await db.collection("events").doc(eventId).update({
    coverUrl: url,
    updatedAt: new Date().toISOString(),
  });
  revalidatePath("/admin/events");
  revalidatePath("/hackathons");
  return { ok: true as const };
}