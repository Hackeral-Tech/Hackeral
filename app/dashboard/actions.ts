"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getDraft, getEventIdByCode } from "@/lib/db";

const clean = (value: FormDataEntryValue | null, max = 4000) =>
  String(value ?? "").trim().slice(0, max);

export async function createDraft(formData: FormData) {
  const session = await requireSession("/dashboard/drafts");
  if (!session.db || !session.user) redirect("/login");

  const title = clean(formData.get("title"), 120);
  if (title.length < 2) redirect("/dashboard/drafts/new?error=title");

  const code = clean(formData.get("event"), 12);
  const eventId = code ? await getEventIdByCode(code) : null;

  const ref = await session.db.collection("drafts").add({
    userId: session.user.uid,
    eventId,
    title,
    summary: clean(formData.get("summary"), 2000) || null,
    repoUrl: clean(formData.get("repo"), 500) || null,
    demoUrl: clean(formData.get("demo"), 500) || null,
    writeup: clean(formData.get("writeup"), 20000) || null,
    status: "draft",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  revalidatePath("/dashboard/drafts");
  redirect(`/dashboard/drafts/${ref.id}`);
}

export async function updateDraft(formData: FormData) {
  const session = await requireSession("/dashboard");
  if (!session.db || !session.user) return;

  const id = clean(formData.get("id"), 60);
  if (!id) return;
  const ref = session.db.collection("drafts").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.userId !== session.user.uid) return;

  const status = clean(formData.get("status"), 20);
  await ref.update({
    title: clean(formData.get("title"), 120),
    summary: clean(formData.get("summary"), 2000) || null,
    repoUrl: clean(formData.get("repo"), 500) || null,
    demoUrl: clean(formData.get("demo"), 500) || null,
    writeup: clean(formData.get("writeup"), 20000) || null,
    status: ["draft", "ready", "submitted"].includes(status) ? status : "draft",
    updatedAt: new Date().toISOString(),
  });

  revalidatePath(`/dashboard/drafts/${id}`);
  revalidatePath("/dashboard/drafts");
  revalidatePath("/dashboard");
}

export async function deleteDraft(formData: FormData) {
  const session = await requireSession("/dashboard/drafts");
  if (!session.db || !session.user) return;
  const id = clean(formData.get("id"), 60);
  const ref = session.db.collection("drafts").doc(id);
  const snap = await ref.get();
  if (snap.exists && snap.data()?.userId === session.user.uid) await ref.delete();
  revalidatePath("/dashboard/drafts");
  redirect("/dashboard/drafts");
}

export async function draftWithAi(formData: FormData) {
  const session = await requireSession("/dashboard");
  if (!session.db || !session.user) return;
  const id = clean(formData.get("id"), 60);
  const draft = await getDraft(session.user.uid, id);
  if (!draft) return;

  let eventTitle: string | null = null;
  if (draft.eventId) {
    const event = await session.db.collection("events").doc(draft.eventId).get();
    eventTitle = (event.data()?.title as string) ?? null;
  }

  const { generateDraftOutline } = await import("@/lib/ai");
  const outline = await generateDraftOutline({
    title: draft.title,
    summary: draft.summary,
    eventTitle,
    notes: draft.writeup,
  });

  if (outline) {
    await session.db.collection("drafts").doc(id).update({
      summary: draft.summary || outline.summary,
      writeup: outline.writeup,
      updatedAt: new Date().toISOString(),
    });
    revalidatePath(`/dashboard/drafts/${id}`);
  }
}
