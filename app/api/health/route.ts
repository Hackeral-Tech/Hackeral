import { NextResponse } from "next/server";
import { adminAuth, adminDb, firebaseAdminConfigured } from "@/lib/firebase/admin";
import { storageConfigured, storageHealthy } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Is the deployment able to publish anything, and if not where does it stop?
 *
 * This is deliberately public and deliberately boring: booleans for "is the key present",
 * counts for "how far did the pipeline get", and the most recent refusals with their reason.
 * It answers "why is the directory empty" without anyone reading a log, and it leaks no
 * secret — a key is reported as present, never as a value.
 */
export async function GET() {
  const auth = adminAuth();
  const db = adminDb();
  let firestore = false;
  let firestoreError: string | null = null;

  const engine: {
    exa: boolean;
    gemini: boolean;
    cronSecret: boolean;
    candidates: Record<string, number>;
    publishedEvents: number | null;
    recentRejections: Array<{ url: string; reason: string | null; score: number | null }>;
    lastRuns: Array<{ kind: string; at: string | null; status: string | null; counters: Record<string, number> | null }>;
    error: string | null;
  } = {
    exa: Boolean(process.env.EXA_API_KEY),
    gemini: Boolean(process.env.AI_API_KEY || process.env.GEMINI_API_KEY),
    cronSecret: Boolean(process.env.CRON_SECRET),
    candidates: {},
    publishedEvents: null,
    recentRejections: [],
    lastRuns: [],
    error: null,
  };

  if (db) {
    try {
      await db.collection("profiles").limit(1).get();
      firestore = true;
    } catch (error) {
      firestoreError = (error as { code?: string }).code ?? "unknown";
    }

    if (firestore) {
      try {
        const [eventsCount, candidatesSnap, jobsSnap] = await Promise.all([
          db.collection("events").where("status", "==", "published").count().get(),
          db.collection("discoveryCandidates").limit(500).get(),
          db.collection("discoveryJobs").limit(10).get(),
        ]);

        engine.publishedEvents = eventsCount.data().count;

        for (const doc of candidatesSnap.docs) {
          const status = String(doc.data().status ?? "unknown");
          engine.candidates[status] = (engine.candidates[status] ?? 0) + 1;
        }

        engine.recentRejections = candidatesSnap.docs
          .filter((doc) => doc.data().status === "rejected")
          .map((doc) => {
            const data = doc.data();
            return {
              url: String(data.url ?? ""),
              reason: typeof data.rejectionReason === "string" ? data.rejectionReason.slice(0, 220) : null,
              score: typeof data.score === "number" ? data.score : null,
            };
          })
          .slice(0, 5);

        engine.lastRuns = jobsSnap.docs
          .map((doc) => {
            const data = doc.data();
            return {
              kind: String(data.kind ?? doc.id),
              at: typeof data.lastRunAt === "string" ? data.lastRunAt : null,
              status: typeof data.lastStatus === "string" ? data.lastStatus : null,
              counters: (data.lastCounters as Record<string, number> | undefined) ?? null,
            };
          })
          .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")))
          .slice(0, 6);
      } catch (error) {
        const described = error as { code?: string; message?: string };
        engine.error = described.message ?? described.code ?? "engine probe failed";
      }
    }
  }

  return NextResponse.json({
    configured: firebaseAdminConfigured(),
    auth: Boolean(auth),
    firestore,
    firestoreError,
    project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? null,
    storageConfigured: storageConfigured(),
    storage: await storageHealthy(),
    engine,
  });
}
