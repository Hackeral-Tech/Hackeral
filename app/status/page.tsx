import type { Metadata } from "next";
import Link from "next/link";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { searchEvents } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Status · Hackeral",
  description: "Live status for Hackeral's directory, accounts and search.",
};

type Tone = "ok" | "warn" | "bad";

function Row({ name, detail, tone }: { name: string; detail: string; tone: Tone }) {
  const label = tone === "ok" ? "Operational" : tone === "warn" ? "Degraded" : "Down";
  const color = tone === "ok" ? "tw-text-lime" : tone === "warn" ? "tw-text-[#f5c76e]" : "tw-text-[#f28b82]";
  const dot = tone === "ok" ? "tw-bg-lime" : tone === "warn" ? "tw-bg-[#f5c76e]" : "tw-bg-[#f28b82]";
  return (
    <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-b tw-border-white/[0.08] tw-py-4 last:tw-border-0">
      <div>
        <p className="tw-m-0 tw-text-[15px] tw-font-medium tw-text-white/90">{name}</p>
        <p className="tw-mb-0 tw-mt-0.5 tw-text-xs tw-text-white/40">{detail}</p>
      </div>
      <span className={`tw-flex tw-flex-none tw-items-center tw-gap-2 tw-text-[12px] ${color}`}>
        <i className={`tw-h-1.5 tw-w-1.5 tw-rounded-full ${dot}`} />
        {label}
      </span>
    </div>
  );
}

export default async function StatusPage() {
  const auth = adminAuth();
  const db = adminDb();

  let accountsOk = false;
  if (auth) {
    try {
      await auth.listUsers(1);
      accountsOk = true;
    } catch {
      accountsOk = false;
    }
  }

  let listingsOk = false;
  let published = 0;
  if (db) {
    try {
      const snap = await db.collection("events").where("status", "==", "published").limit(25).get();
      listingsOk = true;
      published = snap.size;
    } catch {
      listingsOk = false;
    }
  }

  let searchOk = false;
  try {
    await searchEvents({ q: "lagos" });
    searchOk = true;
  } catch {
    searchOk = false;
  }

  const allOk = accountsOk && listingsOk && searchOk;
  const checked = new Date().toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  });

  return (
    <main className="tw-min-h-[100svh] tw-bg-[#0f0f0f] tw-px-5 tw-py-6 md:tw-px-8 md:tw-py-10">
      <div className="tw-mx-auto tw-w-full tw-max-w-[760px]">
        <header className="tw-flex tw-items-center tw-justify-between tw-gap-4">
          <Link href="https://hackeral.tech" className="tw-flex tw-items-center tw-gap-3 tw-text-white">
            <img src="/hackeral-logo.png" alt="" width={34} height={34} className="tw-rounded-lg" />
            <span className="tw-font-display tw-text-lg tw-tracking-[-0.02em]">Hackeral</span>
          </Link>
          <Link href="https://hackeral.tech" className="tw-text-[12px] tw-text-white/45 hover:tw-text-lime">
            Back to site
          </Link>
        </header>

        <section className="tw-mt-14">
          <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-[10.5px] tw-uppercase tw-tracking-[0.16em] tw-text-white/40">
            <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
            System status
          </p>
          <h1 className="tw-mb-3 tw-mt-3 tw-font-display tw-text-[clamp(38px,6vw,58px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
            {allOk ? "All systems operational." : "Some systems are degraded."}
          </h1>
          <p className="tw-m-0 tw-max-w-[52ch] tw-text-[15px] tw-leading-relaxed tw-text-white/50">
            Live checks for the services you use. This page tests the directory, accounts and search on
            every request.
          </p>
        </section>

        <section className="tw-mt-10 tw-rounded-2xl tw-border tw-border-white/[0.1] tw-bg-white/[0.03] tw-px-5 tw-py-2 md:tw-px-7">
          <Row name="Website and directory" detail="Public pages and approved listings" tone="ok" />
          <Row
            name="Accounts"
            detail="Email/password, Google and GitHub sign-in"
            tone={accountsOk ? "ok" : "warn"}
          />
          <Row
            name="Listings"
            detail={published ? `${published} published ${published === 1 ? "call" : "calls"}` : "Directory is ready for the first calls"}
            tone={listingsOk ? "ok" : "warn"}
          />
          <Row
            name="Search"
            detail="Keyword and natural-language search"
            tone={searchOk ? "ok" : "warn"}
          />
        </section>

        <div className="tw-mt-6 tw-flex tw-flex-col tw-justify-between tw-gap-2 tw-text-[11px] tw-text-white/30 sm:tw-flex-row">
          <span>Last checked {checked} (WAT)</span>
          <span>No known incidents.</span>
        </div>

        <footer className="tw-mt-16 tw-border-t tw-border-white/[0.08] tw-pt-5 tw-text-[11px] tw-text-white/30">
          Hackeral ·{" "}
          <a href="https://hackeral.tech" className="tw-text-white/50 hover:tw-text-lime">
            hackeral.tech
          </a>
        </footer>
      </div>
    </main>
  );
}
