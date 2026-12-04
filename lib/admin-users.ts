import type { Firestore } from "firebase-admin/firestore";
import type { UserRecord } from "firebase-admin/auth";
import { adminAuth } from "@/lib/firebase/admin";

/** Admin-only reads for the people page: accounts from Firebase Auth, joined to their Firestore
 *  profile, their tracked calls, prep tasks and drafts. Nothing here is cached — an admin page
 *  always reads the live store. */

export type AccountRow = {
  uid: string;
  name: string;
  email: string;
  handle: string;
  role: string;
  joined: string;
  lastSeen: string;
  tracked: number;
  drafts: number;
  tasks: number;
  providers: string[];
  disabled: boolean;
  fromAuth: boolean;
};

export type AccountStats = {
  accounts: number;
  newThisWeek: number;
  seenThisWeek: number;
  peopleTracking: number;
  trackedCalls: number;
  drafts: number;
};

export type AccountsPayload = {
  rows: AccountRow[];
  stats: AccountStats;
  stages: Record<string, number>;
  top: Array<{ code: string; count: number }>;
  authError: string;
};

export type TrackedCall = {
  id: string;
  code: string;
  title: string;
  city: string;
  deadline: string;
  stage: string;
  updatedAt: string;
};

export type AccountDraft = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
};

export type AccountDetail = {
  uid: string;
  name: string;
  email: string;
  handle: string;
  role: string;
  joined: string;
  lastSeen: string;
  providers: string[];
  disabled: boolean;
  avatarUrl: string;
  headline: string;
  location: string;
  website: string;
  github: string;
  x: string;
  saved: TrackedCall[];
  drafts: AccountDraft[];
  tasks: { total: number; done: number };
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function iso(value: unknown): string {
  if (!value || typeof value !== "string") return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadAccounts(db: Firestore): Promise<AccountsPayload> {
  const auth = adminAuth();
  let authUsers: UserRecord[] = [];
  let authError = "";

  if (!auth) {
    authError = "Firebase Auth is not configured on this deployment.";
  } else {
    try {
      authUsers = (await auth.listUsers(1000)).users;
    } catch (error) {
      authError = error instanceof Error ? error.message : "Could not list Auth users.";
    }
  }

  const [profilesSnap, savedSnap, draftsSnap, tasksSnap] = await Promise.all([
    db.collection("profiles").limit(1000).get(),
    db.collection("savedEvents").select("userId", "eventCode", "stage").limit(5000).get(),
    db.collection("drafts").select("userId").limit(2000).get(),
    db.collection("prepTasks").select("userId").limit(5000).get(),
  ]);

  const profiles = new Map<string, Record<string, any>>(
    profilesSnap.docs.map((doc) => [doc.id, doc.data() as Record<string, any>]),
  );

  const tracked = new Map<string, number>();
  const stageCounts: Record<string, number> = {};
  const byCode = new Map<string, number>();

  for (const doc of savedSnap.docs) {
    const data = doc.data() as Record<string, any>;
    const uid = text(data.userId);
    if (uid) tracked.set(uid, (tracked.get(uid) ?? 0) + 1);
    const stage = text(data.stage, "interested");
    stageCounts[stage] = (stageCounts[stage] ?? 0) + 1;
    const code = text(data.eventCode);
    if (code) byCode.set(code, (byCode.get(code) ?? 0) + 1);
  }

  const draftCounts = new Map<string, number>();
  for (const doc of draftsSnap.docs) {
    const uid = text((doc.data() as Record<string, any>).userId);
    if (uid) draftCounts.set(uid, (draftCounts.get(uid) ?? 0) + 1);
  }

  const taskCounts = new Map<string, number>();
  for (const doc of tasksSnap.docs) {
    const uid = text((doc.data() as Record<string, any>).userId);
    if (uid) taskCounts.set(uid, (taskCounts.get(uid) ?? 0) + 1);
  }

  const rows: AccountRow[] = [];
  const seen = new Set<string>();

  for (const user of authUsers) {
    const profile = profiles.get(user.uid) ?? null;
    seen.add(user.uid);
    rows.push({
      uid: user.uid,
      name: text(profile?.fullName, text(user.displayName, "Unnamed account")),
      email: text(profile?.email, text(user.email)),
      handle: text(profile?.handle).replace(/^@/, ""),
      role: text(profile?.role, "builder"),
      joined: iso(user.metadata.creationTime) || iso(profile?.createdAt),
      lastSeen: iso(user.metadata.lastSignInTime) || iso(profile?.lastLoginAt),
      tracked: tracked.get(user.uid) ?? 0,
      drafts: draftCounts.get(user.uid) ?? 0,
      tasks: taskCounts.get(user.uid) ?? 0,
      providers: (user.providerData ?? []).map((entry) => entry.providerId),
      disabled: user.disabled,
      fromAuth: true,
    });
  }

  for (const [uid, profile] of profiles) {
    if (seen.has(uid)) continue;
    rows.push({
      uid,
      name: text(profile.fullName, "Unnamed account"),
      email: text(profile.email),
      handle: text(profile.handle).replace(/^@/, ""),
      role: text(profile.role, "builder"),
      joined: iso(profile.createdAt),
      lastSeen: iso(profile.lastLoginAt),
      tracked: tracked.get(uid) ?? 0,
      drafts: draftCounts.get(uid) ?? 0,
      tasks: taskCounts.get(uid) ?? 0,
      providers: [],
      disabled: false,
      fromAuth: false,
    });
  }

  rows.sort((a, b) => (b.lastSeen || b.joined).localeCompare(a.lastSeen || a.joined));

  const now = Date.now();
  const fresh = (value: string) => {
    if (!value) return false;
    const time = new Date(value).getTime();
    return Number.isFinite(time) && now - time <= WEEK_MS;
  };

  const stats: AccountStats = {
    accounts: rows.length,
    newThisWeek: rows.filter((row) => fresh(row.joined)).length,
    seenThisWeek: rows.filter((row) => fresh(row.lastSeen)).length,
    peopleTracking: rows.filter((row) => row.tracked > 0).length,
    trackedCalls: rows.reduce((sum, row) => sum + row.tracked, 0),
    drafts: rows.reduce((sum, row) => sum + row.drafts, 0),
  };

  const top = [...byCode.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return { rows, stats, stages: stageCounts, top, authError };
}

export async function loadAccount(db: Firestore, uid: string): Promise<AccountDetail | null> {
  const auth = adminAuth();
  let authUser: UserRecord | null = null;

  if (auth) {
    try {
      authUser = await auth.getUser(uid);
    } catch {
      /* deleted Auth user: the profile may still be here */
    }
  }

  const profileSnap = await db.collection("profiles").doc(uid).get();
  const profile = profileSnap.exists ? (profileSnap.data() as Record<string, any>) : null;
  if (!authUser && !profile) return null;

  const [savedSnap, draftsSnap, tasksSnap] = await Promise.all([
    db.collection("savedEvents").where("userId", "==", uid).get(),
    db.collection("drafts").where("userId", "==", uid).get(),
    db.collection("prepTasks").where("userId", "==", uid).get(),
  ]);

  const savedRaw = savedSnap.docs.map((doc) => ({ id: doc.id, data: doc.data() as Record<string, any> }));
  savedRaw.sort((a, b) => text(b.data.updatedAt).localeCompare(text(a.data.updatedAt)));

  const eventIds = [...new Set(savedRaw.map((entry) => text(entry.data.eventId)).filter(Boolean))];
  const eventDocs = eventIds.length
    ? await db.getAll(...eventIds.map((id) => db.collection("events").doc(id)))
    : [];
  const eventById = new Map(
    eventDocs.filter((doc) => doc.exists).map((doc) => [doc.id, doc.data() as Record<string, any>]),
  );

  const saved: TrackedCall[] = savedRaw.map(({ data }) => {
    const event = eventById.get(text(data.eventId));
    return {
      id: text(data.eventId),
      code: text(data.eventCode, text(event?.code)),
      title: text(event?.title, text(data.eventCode, "Untitled call")),
      city: text(event?.city),
      deadline: text(event?.deadline),
      stage: text(data.stage, "interested"),
      updatedAt: text(data.updatedAt),
    };
  });

  const drafts: AccountDraft[] = draftsSnap.docs
    .map((doc) => {
      const data = doc.data() as Record<string, any>;
      return {
        id: doc.id,
        title: text(data.title, "Untitled draft"),
        status: text(data.status, "draft"),
        updatedAt: text(data.updatedAt),
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const tasks = tasksSnap.docs.map((doc) => doc.data() as Record<string, any>);

  return {
    uid,
    name: text(profile?.fullName, text(authUser?.displayName, "Unnamed account")),
    email: text(profile?.email, text(authUser?.email)),
    handle: text(profile?.handle).replace(/^@/, ""),
    role: text(profile?.role, "builder"),
    joined: iso(authUser?.metadata.creationTime) || iso(profile?.createdAt),
    lastSeen: iso(authUser?.metadata.lastSignInTime) || iso(profile?.lastLoginAt),
    providers: (authUser?.providerData ?? []).map((entry) => entry.providerId),
    disabled: authUser?.disabled ?? false,
    avatarUrl: text(profile?.avatarUrl, text(authUser?.photoURL)),
    headline: text(profile?.headline),
    location: text(profile?.location),
    website: text(profile?.website),
    github: text(profile?.github),
    x: text(profile?.x),
    saved,
    drafts,
    tasks: { total: tasks.length, done: tasks.filter((task) => task.done === true).length },
  };
}
