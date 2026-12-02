import type { Firestore } from "firebase-admin/firestore";
import { adminDb } from "./firebase/admin";

export type Profile = {
  id: string;
  email: string | null;
  fullName: string;
  handle: string;
  role: "builder" | "organizer" | "admin";
  headline: string;
  bio: string;
  location: string;
  website: string;
  github: string;
  x: string;
  avatarUrl: string;
  createdAt: string;
  updatedAt: string;
};

export const HANDLE_RE = /^[a-z0-9][a-z0-9-]{2,23}$/;

const RESERVED = new Set([
  "admin",
  "api",
  "auth",
  "cities",
  "dashboard",
  "discover",
  "event",
  "events",
  "hackathons",
  "login",
  "organisers",
  "profile",
  "search",
  "settings",
  "signup",
  "status",
  "submit",
  "u",
  "verify-email",
]);

export function slugHandle(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 24);
}

export function isReservedHandle(handle: string) {
  return RESERVED.has(handle);
}

export function handleFrom(name?: string | null, email?: string | null) {
  return slugHandle(name?.trim() || email?.split("@")[0] || "builder") || "builder";
}

export function mapProfile(id: string, data: Record<string, unknown>): Profile {
  return {
    id,
    email: typeof data.email === "string" ? data.email : null,
    fullName: typeof data.fullName === "string" ? data.fullName : "",
    handle: typeof data.handle === "string" ? data.handle : "",
    role: data.role === "admin" || data.role === "organizer" ? data.role : "builder",
    headline: typeof data.headline === "string" ? data.headline : "",
    bio: typeof data.bio === "string" ? data.bio : "",
    location: typeof data.location === "string" ? data.location : "",
    website: typeof data.website === "string" ? data.website : "",
    github: typeof data.github === "string" ? data.github : "",
    x: typeof data.x === "string" ? data.x : "",
    avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : "",
    createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
  };
}

/** Give every account a stable public handle once. Runs on the first request that sees a
 *  profile without one, then never again. */
export async function ensureHandle(uid: string, data: Record<string, unknown>): Promise<string> {
  const existing = typeof data.handle === "string" ? data.handle.toLowerCase() : "";
  if (HANDLE_RE.test(existing)) return existing;

  const db = adminDb();
  const base = handleFrom(data.fullName as string, data.email as string);
  if (!db) return `${base}-${uid.slice(0, 4)}`.slice(0, 24);

  let candidate = RESERVED.has(base) || base.length < 3 ? `${base}-${uid.slice(0, 4)}` : base;
  for (let attempt = 1; attempt <= 8; attempt++) {
    if (HANDLE_RE.test(candidate)) {
      const taken = await db.collection("profiles").where("handle", "==", candidate).limit(1).get();
      if (taken.empty || taken.docs[0].id === uid) break;
    }
    candidate = `${base}-${attempt + 1}`.slice(0, 24);
  }

  await db.collection("profiles").doc(uid).set(
    { handle: candidate, updatedAt: new Date().toISOString() },
    { merge: true },
  );
  return candidate;
}

export async function handleTaken(handle: string, exceptUid: string): Promise<boolean> {
  const db = adminDb();
  if (!db) return false;
  const snap = await db.collection("profiles").where("handle", "==", handle).limit(1).get();
  return !snap.empty && snap.docs[0].id !== exceptUid;
}

export async function getProfileByHandle(handle: string): Promise<Profile | null> {
  const db = adminDb();
  if (!db) return null;
  const clean = handle.toLowerCase();
  const snap = await db.collection("profiles").where("handle", "==", clean).limit(1).get();
  if (snap.empty) return null;
  return mapProfile(snap.docs[0].id, snap.docs[0].data());
}

export async function saveProfile(uid: string, patch: Record<string, unknown>) {
  const db = adminDb();
  if (!db) return false;
  await db.collection("profiles").doc(uid).set(
    { ...patch, updatedAt: new Date().toISOString() },
    { merge: true },
  );
  return true;
}

/* ---- sessions ---- */

export type SessionRecord = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  userAgent: string;
  ip: string;
};

export async function recordSession(
  db: Firestore,
  uid: string,
  request: Request,
) {
  const now = new Date().toISOString();
  const userAgent = request.headers.get("user-agent") ?? "";
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? "";
  await db.collection("sessions").add({ uid, createdAt: now, lastSeenAt: now, userAgent, ip });
  await db.collection("profiles").doc(uid).set({ lastLoginAt: now, lastLoginIp: ip }, { merge: true });
}

export async function listSessions(uid: string, limit = 6): Promise<SessionRecord[]> {
  const db = adminDb();
  if (!db) return [];
  const snap = await db.collection("sessions").where("uid", "==", uid).limit(25).get();
  return snap.docs
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
        lastSeenAt: typeof data.lastSeenAt === "string" ? data.lastSeenAt : "",
        userAgent: typeof data.userAgent === "string" ? data.userAgent : "",
        ip: typeof data.ip === "string" ? data.ip : "",
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export async function clearSessions(uid: string) {
  const db = adminDb();
  if (!db) return;
  const snap = await db.collection("sessions").where("uid", "==", uid).get();
  if (snap.empty) return;
  const batch = db.batch();
  snap.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
}

/** Read a user-agent into "Chrome on macOS" for the settings page. */
export function describeAgent(userAgent: string) {
  const ua = userAgent || "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown OS";
  return `${browser} on ${os}`;
}
