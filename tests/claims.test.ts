/* Stuck-candidate recovery.
 *
 * The failure this covers actually happened: a 60-second function was killed mid-verification,
 * leaving a candidate in `verifying`. The queue did not look there, so the candidate was
 * invisible for ever, and each re-claim spent an attempt it never earned. The directory
 * showed dozens of discoveries and nothing published.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { fakeDb, type FakeFirestore } from "./support/fake-firestore";
import { CLAIM_STALE_MS, claimCandidate, isStaleClaim } from "../lib/engine/store";
import type { CandidateDoc } from "../lib/engine/types";

let db: FakeFirestore;

function seed(id: string, patch: Partial<CandidateDoc>) {
  db.docs.set(`discoveryCandidates/${id}`, {
    url: `https://example.com/${id}`,
    title: "Some hackathon",
    status: "discovered",
    attempts: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...patch,
  });
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

beforeEach(() => {
  db = fakeDb();
});

describe("claimCandidate", () => {
  it("claims a fresh candidate and counts the attempt", async () => {
    seed("a", {});
    const claimed = await claimCandidate(db as never, "a", 3);
    expect(claimed?.status).toBe("extracting");
    expect(claimed?.attempts).toBe(1);
    expect(db.docs.get("discoveryCandidates/a")?.status).toBe("extracting");
  });

  it("never touches a claim held by a live worker", async () => {
    seed("a", { status: "verifying", attempts: 1, lastAttemptAt: ago(30_000) });
    expect(await claimCandidate(db as never, "a", 3)).toBeNull();
  });

  it("reclaims a claim left by a worker that died, without spending an attempt", async () => {
    seed("a", { status: "verifying", attempts: 2, lastAttemptAt: ago(CLAIM_STALE_MS + 60_000) });
    const claimed = await claimCandidate(db as never, "a", 3);
    expect(claimed?.status).toBe("extracting");
    expect(claimed?.attempts).toBe(2);
  });

  it("reclaims a stale in-flight candidate even after its attempts are used up", async () => {
    seed("a", { status: "scoring", attempts: 3, lastAttemptAt: ago(CLAIM_STALE_MS + 60_000) });
    const claimed = await claimCandidate(db as never, "a", 3);
    expect(claimed).not.toBeNull();
    expect(claimed?.attempts).toBe(3);
  });

  it("refuses a queued candidate that has used up its attempts", async () => {
    seed("a", { status: "discovered", attempts: 3 });
    expect(await claimCandidate(db as never, "a", 3)).toBeNull();
  });

  it("refuses anything already settled", async () => {
    for (const status of ["published", "rejected", "duplicate"] as const) {
      seed(status, { status });
      expect(await claimCandidate(db as never, status, 3)).toBeNull();
    }
  });
});

describe("isStaleClaim", () => {
  it("is false for a status that is not in flight", () => {
    expect(isStaleClaim({ status: "discovered", lastAttemptAt: ago(10 * 60_000) })).toBe(false);
    expect(isStaleClaim({ status: "published", lastAttemptAt: ago(10 * 60_000) })).toBe(false);
  });

  it("is true once the claim is older than the window", () => {
    expect(isStaleClaim({ status: "verifying", lastAttemptAt: ago(CLAIM_STALE_MS + 1) })).toBe(true);
    expect(isStaleClaim({ status: "verifying", lastAttemptAt: ago(1_000) })).toBe(false);
  });

  it("treats a claim with no timestamp as stale", () => {
    expect(isStaleClaim({ status: "extracting", lastAttemptAt: null })).toBe(true);
  });
});
