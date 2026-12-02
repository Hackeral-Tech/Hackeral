/* Username ownership.
 *
 * The rule is GitHub's: one account per username, case-insensitive, and a rename frees the
 * old name. These tests run against the in-memory Firestore, so the transaction that makes
 * the claim safe is the real one. */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type FakeFirestore } from "./support/fake-firestore";

const holder = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("../lib/firebase/admin", () => ({
  adminDb: () => holder.db,
  adminAuth: () => null,
  firebaseAdminConfigured: () => true,
}));

import { claimHandle, ensureHandle, isHandleAvailable, normalizeHandle } from "../lib/profile";

let db: FakeFirestore;

beforeEach(() => {
  db = fakeDb();
  holder.db = db;
});

function seedProfile(uid: string, data: Record<string, unknown>) {
  db.docs.set(`profiles/${uid}`, { ...data });
}

describe("username validation", () => {
  it("normalises case and a leading @", () => {
    expect(normalizeHandle("  @Tobi  ")).toBe("tobi");
  });

  it("rejects names that are too short, too long, or badly shaped", async () => {
    expect((await isHandleAvailable("ab")).reason).toBe("invalid");
    expect((await isHandleAvailable("has space")).reason).toBe("invalid");
    expect((await isHandleAvailable("-leading")).reason).toBe("invalid");
    expect((await isHandleAvailable("a".repeat(25))).reason).toBe("invalid");
  });

  it("refuses reserved routes, so a username cannot shadow a page", async () => {
    for (const reserved of ["admin", "signup", "api", "dashboard", "hackathons"]) {
      expect((await isHandleAvailable(reserved)).reason).toBe("reserved");
    }
    // "u" is a real route and only one character, so it fails the length rule first.
    expect((await isHandleAvailable("u")).available).toBe(false);
  });

  it("accepts a normal name", async () => {
    const result = await isHandleAvailable("abdulqoyum");
    expect(result.available).toBe(true);
    expect(result.handle).toBe("abdulqoyum");
  });
});

describe("claiming", () => {
  it("gives the name to the first account and refuses the second", async () => {
    seedProfile("uid-1", { email: "one@example.com" });
    seedProfile("uid-2", { email: "two@example.com" });

    const first = await claimHandle("uid-1", "tobi");
    expect(first.ok).toBe(true);
    expect(db.docs.get("profiles/uid-1")?.handle).toBe("tobi");
    expect(db.docs.get("handles/tobi")?.uid).toBe("uid-1");

    const second = await claimHandle("uid-2", "TOBI");
    expect(second).toEqual({ ok: false, reason: "taken" });
    expect(db.docs.get("profiles/uid-2")?.handle).toBeUndefined();
  });

  it("is case-insensitive", async () => {
    seedProfile("uid-1", {});
    seedProfile("uid-2", {});
    await claimHandle("uid-1", "Tobi");
    const second = await claimHandle("uid-2", "tobi");
    expect(second.ok).toBe(false);
  });

  it("lets the same account re-save its own name", async () => {
    seedProfile("uid-1", {});
    await claimHandle("uid-1", "tobi");
    const again = await claimHandle("uid-1", "tobi");
    expect(again).toEqual({ ok: true, handle: "tobi" });
  });

  it("releases the old name when someone renames", async () => {
    seedProfile("uid-1", {});
    seedProfile("uid-2", {});

    await claimHandle("uid-1", "tobi");
    const renamed = await claimHandle("uid-1", "tobiloba");
    expect(renamed).toEqual({ ok: true, handle: "tobiloba" });

    expect(db.docs.has("handles/tobi")).toBe(false);
    expect(db.docs.get("handles/tobiloba")?.uid).toBe("uid-1");

    const other = await claimHandle("uid-2", "tobi");
    expect(other.ok).toBe(true);
  });

  it("respects a username held by an account created before reservations existed", async () => {
    seedProfile("legacy", { handle: "tobi" });
    seedProfile("uid-2", {});

    expect((await isHandleAvailable("tobi")).reason).toBe("taken");
    const claim = await claimHandle("uid-2", "tobi");
    expect(claim).toEqual({ ok: false, reason: "taken" });

    // The original owner can still keep it.
    const owner = await isHandleAvailable("tobi", "legacy");
    expect(owner.available).toBe(true);
  });

  it("treats the same account's own legacy handle as available", async () => {
    seedProfile("legacy", { handle: "tobi" });
    expect((await isHandleAvailable("tobi", "legacy")).available).toBe(true);
  });
});

describe("automatic handles for provider sign-ups", () => {
  it("derives an available name from the account, avoiding collisions", async () => {
    seedProfile("uid-1", { fullName: "Tobi Adeyemi", email: "tobi@example.com" });
    seedProfile("uid-2", { fullName: "Tobi Adeyemi", email: "tobi@example.com" });

    const first = await ensureHandle("uid-1", { fullName: "Tobi Adeyemi", email: "tobi@example.com" });
    expect(first).toBe("tobi-adeyemi");

    const second = await ensureHandle("uid-2", { fullName: "Tobi Adeyemi", email: "tobi@example.com" });
    expect(second).not.toBe(first);
    expect(db.docs.get(`handles/${second}`)?.uid).toBe("uid-2");
  });

  it("never assigns a reserved route", async () => {
    seedProfile("uid-1", { fullName: "Admin", email: "admin@example.com" });
    const handle = await ensureHandle("uid-1", { fullName: "Admin", email: "admin@example.com" });
    expect(handle).not.toBe("admin");
    expect(handle.startsWith("admin-")).toBe(true);
  });

  it("keeps a handle the account already owns, so a rename survives the next login", async () => {
    seedProfile("uid-1", { fullName: "Tobi Adeyemi", email: "tobi@example.com", handle: "tobiloba" });
    const handle = await ensureHandle("uid-1", {
      fullName: "Tobi Adeyemi",
      email: "tobi@example.com",
      handle: "tobiloba",
    });
    expect(handle).toBe("tobiloba");
  });
});
