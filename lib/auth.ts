import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "./firebase/admin";

export type Profile = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: "builder" | "organizer" | "admin";
};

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
    const data = snap.data();
    const profile: Profile = {
      id: decoded.uid,
      email: decoded.email ?? null,
      fullName: (data?.fullName as string) ?? decoded.name ?? null,
      role: (data?.role as Profile["role"]) ?? "builder",
    };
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
