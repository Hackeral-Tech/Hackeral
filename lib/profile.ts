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
  "about",
  "admin",
  "api",
  "auth",
  "billing",
  "cities",
  "dashboard",
  "discover",
  "event",
  "events",
  "hackathons",
  "help",
  "hackeral",
  "hello",
  "login",
  "mail",
  "mechseiko",
  "official",
  "organisers",
  "profile",
  "root",
  "search",
  "security",
  "settings",
  "signup",
  "status",
  "submit",
  "support",
  "system",
  "team",
  "u",
  "verify-email",
  "verified",
  "www",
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

/** Usernames are case-insensitive, like GitHub: "@Abdul" and "@abdul" are one account. */
export function normalizeHandle(raw: string) {
  return String(raw ?? "").trim().toLowerCase().replace(/^@+/, "");
}

export type HandleClaim =
  | { ok: true; handle: string }
  | { ok: false; reason: "invalid" | "reserved" | "taken" | "unavailable" };

export type HandleAvailability = {
  handle: string;
  available: boolean;
  reason?: "invalid" | "reserved" | "taken" | "unavailable";
};

/**
 * Can this username be taken by `uid`?
 *
 * Two sources of truth are consulted because accounts existed before reservations did: the
 * `handles/{handle}` document (fast, authoritative for new claims) and a lookup on
 * `profiles.handle` for legacy accounts that own a handle without a reservation.
 */
export async function isHandleAvailable(raw: string, uid?: string): Promise<HandleAvailability> {
  const handle = normalizeHandle(raw);
  if (!HANDLE_RE.test(handle)) return { handle, available: false, reason: "invalid" };
  if (isReservedHandle(handle)) return { handle, available: false, reason: "reserved" };

  const db = adminDb();
  if (!db) return { handle, available: false, reason: "unavailable" };

  const reservation = await db.collection("handles").doc(handle).get().catch(() => null);
  if (reservation?.exists) {
    const owner = String(reservation.data()?.uid ?? "");
    return owner === uid && uid ? { handle, available: true } : { handle, available: false, reason: "taken" };
  }

  const legacy = await db.collection("profiles").where("handle", "==", handle).limit(1).get().catch(() => null);
  if (legacy && !legacy.empty && legacy.docs[0].id !== uid) {
    return { handle, available: false, reason: "taken" };
  }

  return { handle, available: true };
}

/**
 * Claim a username for an account, atomically.
 *
 * The reservation document is the lock: two people racing for "@tobi" cannot both win,
 * because the transaction reads and writes the same document. The old handle is released
 * in the same transaction, so a rename never leaves a username permanently burned.
 */
export async function claimHandle(uid: string, raw: string): Promise<HandleClaim> {
  const check = await isHandleAvailable(raw, uid);
  if (!check.available) return { ok: false, reason: check.reason ?? "taken" };
  if (!uid) return { ok: false, reason: "unavailable" };

  const db = adminDb();
  if (!db) return { ok: false, reason: "unavailable" };
  const handle = check.handle;

  try {
    return await db.runTransaction(async (tx) => {
      const handleRef = db.collection("handles").doc(handle);
      const profileRef = db.collection("profiles").doc(uid);
      const handleSnap = await tx.get(handleRef);
      const profileSnap = await tx.get(profileRef);

      if (handleSnap.exists && String(handleSnap.data()?.uid ?? "") !== uid) {
        return { ok: false as const, reason: "taken" as const };
      }

      const previous = profileSnap.exists ? String(profileSnap.data()?.handle ?? "") : "";
      if (previous && previous !== handle) {
        const previousRef = db.collection("handles").doc(previous);
        const previousSnap = await tx.get(previousRef);
        if (previousSnap.exists && String(previousSnap.data()?.uid ?? "") === uid) tx.delete(previousRef);
      }

      tx.set(handleRef, { uid, at: new Date().toISOString() });
      tx.set(profileRef, { handle, updatedAt: new Date().toISOString() }, { merge: true });
      return { ok: true as const, handle };
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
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

/** Give every account a public handle once. Used for accounts that arrive through a
 *  provider (Google, GitHub) and never saw the username field. */
export async function ensureHandle(uid: string, data: Record<string, unknown>): Promise<string> {
  const existing = normalizeHandle(typeof data.handle === "string" ? data.handle : "");
  if (HANDLE_RE.test(existing)) {
    await claimHandle(uid, existing).catch(() => null);
    return existing;
  }

  const base = handleFrom(data.fullName as string, data.email as string);
  const candidates = [
    base,
    `${base}-${uid.slice(0, 4)}`,
    ...Array.from({ length: 6 }, (_, index) => `${base}-${index + 2}`),
  ];

  for (const candidate of candidates) {
    const trimmed = candidate.slice(0, 24);
    if (!HANDLE_RE.test(trimmed) || isReservedHandle(trimmed)) continue;
    const claim = await claimHandle(uid, trimmed).catch(() => null);
    if (claim?.ok) return claim.handle;
  }

  const fallback = `${base}-${uid.slice(0, 6)}`.slice(0, 24);
  await adminDb()
    ?.collection("profiles")
    .doc(uid)
    .set({ handle: fallback, updatedAt: new Date().toISOString() }, { merge: true })
    .catch(() => undefined);
  return fallback;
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
