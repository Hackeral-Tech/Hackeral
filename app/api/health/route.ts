import { NextResponse } from "next/server";
import { adminAuth, adminDb, firebaseAdminConfigured } from "@/lib/firebase/admin";
import { storageConfigured, storageHealthy } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = adminAuth();
  const db = adminDb();
  let firestore = false;
  let firestoreError: string | null = null;

  if (db) {
    try {
      await db.collection("profiles").limit(1).get();
      firestore = true;
    } catch (error) {
      firestoreError = (error as { code?: string }).code ?? "unknown";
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
  });
}
