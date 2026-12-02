export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { requireSession } from "@/lib/auth";
import { listEvents } from "@/lib/db";
import { createDraft } from "../../actions";

export const metadata: Metadata = { title: "New draft · Hackeral" };

const input =
  "tw-h-12 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[15px] tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none";
const label = "tw-text-[13px] tw-font-medium tw-text-white/70";
const area =
  "tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-py-3 tw-text-[15px] tw-leading-relaxed tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none";

export default async function NewDraftPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  await requireSession("/dashboard/drafts/new");
  const sp = await searchParams;
  const events = await listEvents();

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <div className="tw-mx-auto tw-w-full tw-max-w-[720px]">
            <Link href="/dashboard/drafts" className="tw-text-[13px] tw-text-white/45 hover:tw-text-lime">
              ← Drafts
            </Link>
            <h1 className="tw-mb-2 tw-mt-4 tw-font-display tw-text-[clamp(34px,4vw,48px)] tw-font-normal tw-leading-[1.05] tw-tracking-[-0.03em]">
              Start a draft
            </h1>
            <p className="tw-m-0 tw-text-base tw-leading-relaxed tw-text-white/55">
              Keep it rough. The outline can come before the team does.
            </p>

            <form action={createDraft} className="tw-mt-8 tw-grid tw-gap-5">
              <div className="tw-grid tw-gap-2">
                <label htmlFor="title" className={label}>
                  Project title
                </label>
                <input id="title" name="title" required maxLength={120} className={input} placeholder="What are you building?" />
              </div>

              <div className="tw-grid tw-gap-2">
                <label htmlFor="event" className={label}>
                  Linked call <span className="tw-text-white/35">(optional)</span>
                </label>
                <select id="event" name="event" defaultValue={sp.event ?? ""} className={input}>
                  <option value="">No call yet</option>
                  {events.map((e) => (
                    <option key={e.code} value={e.code}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tw-grid tw-gap-2">
                <label htmlFor="summary" className={label}>
                  One-line summary
                </label>
                <input id="summary" name="summary" maxLength={240} className={input} placeholder="One sentence a judge understands." />
              </div>

              <div className="tw-grid tw-gap-4 sm:tw-grid-cols-2">
                <div className="tw-grid tw-gap-2">
                  <label htmlFor="repo" className={label}>
                    Repository
                  </label>
                  <input id="repo" name="repo" type="url" className={input} placeholder="https://" />
                </div>
                <div className="tw-grid tw-gap-2">
                  <label htmlFor="demo" className={label}>
                    Demo
                  </label>
                  <input id="demo" name="demo" type="url" className={input} placeholder="https://" />
                </div>
              </div>

              <div className="tw-grid tw-gap-2">
                <label htmlFor="writeup" className={label}>
                  Write-up
                </label>
                <textarea id="writeup" name="writeup" rows={8} className={area} placeholder="The problem, what you built, how it works, what is next." />
              </div>

              <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3 tw-pt-2">
                <button className="btn btn--primary" type="submit">
                  Create draft
                </button>
                <Link href="/dashboard/drafts" className="tw-text-sm tw-text-white/50 hover:tw-text-white">
                  Cancel
                </Link>
              </div>
            </form>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
