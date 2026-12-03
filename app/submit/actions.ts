"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { sendEmail, submissionReceived } from "@/lib/email";
import { canonicalizeUrl, candidateFingerprint, domainOf } from "@/lib/engine/url";
import { upsertDiscoveredCandidate } from "@/lib/engine/store";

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

  /* The submission is a lead, not a publication. It enters the same queue as a discovered
   * page, so the engine fetches it, verifies the organiser, dates, deadline and apply link,
   * scores it, and publishes only if it passes. Anything it cannot verify stays in the admin
   * queue for you. */
  let queuedForEngine = false;
  try {
    const canonical = canonicalizeUrl(data.link);
    if (canonical) {
      const candidate = await upsertDiscoveredCandidate(db, {
        url: canonical,
        originalUrl: data.link,
        domain: domainOf(canonical),
        title: data.hackathon,
        snippet: data.notes || `${data.hackathon} in ${data.city}.`,
        provider: "organiser",
        query: "organiser submission",
        category: "nigeria-hackathons",
        fingerprint: candidateFingerprint(canonical, data.hackathon),
        discoveryScore: 0.9,
      });
      queuedForEngine = true;
      await ref.update({ candidateId: candidate.id, queuedForEngine: true });
    }
  } catch {
    /* the submission is already stored; the admin queue can still handle it */
  }

  await sendEmail({
    to: data.email,
    subject: `We have ${data.hackathon}`,
    html: submissionReceived(data.organiser, data.hackathon),
  });

  redirect(queuedForEngine ? "/submit?sent=1&queued=1" : "/submit?sent=1");
}
