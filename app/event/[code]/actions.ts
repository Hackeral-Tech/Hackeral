"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/admin";

const TASKS = [
  "Read the rubric and tracks",
  "Pick the track and confirm the team",
  "Draft the submission in Hackeral",
  "Record the demo",
];

async function eventId(code: string) {
  const db = adminDb();
  if (!db) return null;
  const snap = await db.collection("events").where("code", "==", code).limit(1).get();
  return snap.empty ? null : snap.docs[0].id;
}

export async function saveEvent(formData: FormData) {
  const code = String(formData.get("code") ?? "");
  const session = await getSession();
  if (!session.user || !session.db) redirect(`/login?next=/event/${code}/`);

  const id = await eventId(code);
  if (!id) return;
  const db = session.db;

  await db
    .collection("savedEvents")
    .doc(`${session.user.uid}_${id}`)
    .set(
      {
        userId: session.user.uid,
        eventId: id,
        eventCode: code,
        stage: "interested",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

  const existing = await db
    .collection("prepTasks")
    .where("userId", "==", session.user.uid)
    .where("eventId", "==", id)
    .limit(1)
    .get();

  if (existing.empty) {
    const batch = db.batch();
    TASKS.forEach((label, index) => {
      const ref = db.collection("prepTasks").doc();
      batch.set(ref, {
        userId: session.user!.uid,
        eventId: id,
        label,
        done: false,
        position: index,
        createdAt: new Date().toISOString(),
      });
    });
    await batch.commit();
  }

  revalidatePath(`/event/${code}`);
  revalidatePath("/dashboard");
}

export async function unsaveEvent(formData: FormData) {
  const code = String(formData.get("code") ?? "");
  const session = await getSession();
  if (!session.user || !session.db) return;

  const id = await eventId(code);
  if (!id) return;
  const db = session.db;

  await db.collection("savedEvents").doc(`${session.user.uid}_${id}`).delete();

  const tasks = await db
    .collection("prepTasks")
    .where("userId", "==", session.user.uid)
    .where("eventId", "==", id)
    .get();
  const batch = db.batch();
  tasks.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();

  revalidatePath(`/event/${code}`);
  revalidatePath("/dashboard");
}

export async function moveStage(formData: FormData) {
  const code = String(formData.get("code") ?? "");
  const stage = String(formData.get("stage") ?? "");
  const allowed = ["interested", "preparing", "submitted", "shortlisted", "won", "lost"];
  if (!allowed.includes(stage)) return;

  const session = await getSession();
  if (!session.user || !session.db) return;
  const id = await eventId(code);
  if (!id) return;

  await session.db
    .collection("savedEvents")
    .doc(`${session.user.uid}_${id}`)
    .update({ stage, updatedAt: new Date().toISOString() });

  revalidatePath(`/event/${code}`);
  revalidatePath("/dashboard");
}

export async function togglePrepTask(formData: FormData) {
  const taskId = String(formData.get("task") ?? "");
  const code = String(formData.get("code") ?? "");
  const done = formData.get("done") === "1";
  const session = await getSession();
  if (!session.user || !session.db || !taskId) return;

  const ref = session.db.collection("prepTasks").doc(taskId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.userId !== session.user.uid) return;
  await ref.update({ done: !done });

  if (code) revalidatePath(`/event/${code}`);
  revalidatePath("/dashboard");
}
