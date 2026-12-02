"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createEventFromApproval } from "@/lib/admin-events";
import { adminDb } from "@/lib/firebase/admin";
import { sendEmail, submissionReceived } from "@/lib/email";

const schema = z.object({
  organiser: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  hackathon: z.string().trim().min(2).max(160),
  city: z.string().trim().min(2).max(80),
  format: z.enum(["In person", "Remote", "Hybrid"]),
  start: z.string().min(1),
  end: z.string().min(1),
  deadline: z.string().min(1),
  link: z.string().url(),
  notes: z.string().max(4000).optional(),
  website: z.string().max(0).optional(),
});

export async function submitCall(formData: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect("/submit?error=fields");

  const data = parsed.data;
  if (data.website) redirect("/submit?sent=1");

  const db = adminDb();
  if (!db) redirect("/submit?error=config");

  const ref = await db.collection("submissions").add({
    organiserName: data.organiser,
    email: data.email,
    payload: {
      hackathon: data.hackathon,
      city: data.city,
      format: data.format,
      start: data.start,
      end: data.end,
      deadline: data.deadline,
      link: data.link,
      notes: data.notes ?? "",
    },
    status: "new",
    createdAt: new Date().toISOString(),
  });

  /* Organisers are not a review queue either: if the call carries real dates and is still
     open, it publishes immediately. Anything malformed stays for a human. */
  const today = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
  const datesOk = /^\d{4}-\d{2}-\d{2}$/.test(data.start) && /^\d{4}-\d{2}-\d{2}$/.test(data.end) && /^\d{4}-\d{2}-\d{2}$/.test(data.deadline);
  const open = data.deadline >= today;
  const duplicate = await db.collection("events").where("sourceUrl", "==", data.link).limit(1).get();

  let eventCode: string | null = null;
  if (datesOk && open && duplicate.empty) {
    const format = data.format === "Remote" ? "remote" : data.format === "Hybrid" ? "hybrid" : "in_person";
    const created = await createEventFromApproval({
      title: data.hackathon,
      summary: data.notes || `${data.hackathon} in ${data.city}.`,
      city: data.city,
      state: "",
      format,
      start: data.start,
      end: data.end,
      deadline: data.deadline,
      eligibility: data.notes || undefined,
      applyUrl: data.link,
      organizerName: data.organiser,
      tracks: [],
      source: "submission",
      sourceUrl: data.link,
      auto: true,
    });
    if (created.ok) {
      eventCode = created.code;
      await ref.update({ status: "auto-published", eventCode: created.code, publishedAt: new Date().toISOString() });
    }
  }

  await sendEmail({
    to: data.email,
    subject: eventCode ? `${data.hackathon} is live on Hackeral` : `We have ${data.hackathon}`,
    html: submissionReceived(data.organiser, data.hackathon),
  });

  redirect(eventCode ? `/submit?sent=1&live=${eventCode}` : "/submit?sent=1");
}
