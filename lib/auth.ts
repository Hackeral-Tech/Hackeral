import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "./firebase/admin";
import { ensureHandle, mapProfile, type Profile } from "./profile";

export type { Profile };

export type Session = {
  user: { uid: string; email: string | null } | null;
  profile: Profile | null;
  db: ReturnType<typeof adminDb>;
};

export async function getSession(): Promise<Session> {
  const auth = adminAuth();
  const db = adminDb();
  if (!auth || !db) return { user: null, profile: null, db: null };

  const token = (await cookies()).get("__session")?.value;
  if (!token) return { user: null, profile: null, db };

  try {
    const decoded = await auth.verifySessionCookie(token, true);
    const snap = await db.collection("profiles").doc(decoded.uid).get();
    const data = (snap.data() ?? {}) as Record<string, unknown>;
    const profile = mapProfile(decoded.uid, {
      ...data,
      email: data.email ?? decoded.email ?? null,
      fullName: data.fullName ?? decoded.name ?? "",
      avatarUrl: data.avatarUrl ?? (typeof decoded.picture === "string" ? decoded.picture : ""),
    });
    if (!profile.handle) {
      try {
        profile.handle = await ensureHandle(decoded.uid, data);
      } catch {
        /* handled by the first request that can write */
      }
    }
    return { user: { uid: decoded.uid, email: decoded.email ?? null }, profile, db };
  } catch {
    return { user: null, profile: null, db };
  }
}

export async function requireSession(next = "/dashboard") {
  const session = await getSession();
  if (!session.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

export async function requireAdmin() {
  const session = await getSession();
  if (!session.user) redirect("/login?next=/admin");
  if (session.profile?.role !== "admin") redirect("/dashboard");
  return session;
}
