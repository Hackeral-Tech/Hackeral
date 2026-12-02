export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { requireSession } from "@/lib/auth";
import { getDrafts } from "@/lib/db";

export const metadata: Metadata = {
  title: "Drafts · Hackeral",
  description: "Project drafts for hackathon submissions.",
};

export default async function DraftsPage() {
  const { user } = await requireSession("/dashboard/drafts");
  const drafts = user ? await getDrafts(user.uid) : [];

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <header className="tw-flex tw-flex-col tw-gap-4 tw-border-b tw-border-white/10 tw-pb-8 md:tw-flex-row md:tw-items-end md:tw-justify-between">
            <div>
              <p className="tw-m-0 tw-font-mono tw-text-xs tw-text-white/45">Your desk / Drafts</p>
              <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(36px,4vw,52px)] tw-font-normal tw-leading-[1.03] tw-tracking-[-0.04em]">
                Project drafts
              </h1>
              <p className="tw-m-0 tw-max-w-[48ch] tw-text-base tw-leading-relaxed tw-text-white/55">
                One place for the write-up, the repo and the demo link. Draft before the clock starts.
              </p>
            </div>
            <Link href="/dashboard/drafts/new" className="btn btn--primary">
              New draft
            </Link>
          </header>

          {drafts.length === 0 ? (
            <div className="tw-mt-8 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-8">
              <p className="tw-m-0 tw-text-base tw-text-white/70">No drafts yet.</p>
              <p className="tw-mb-5 tw-mt-2 tw-max-w-[46ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
                Start with the problem and one concrete detail. You can link a draft to a saved call.
              </p>
              <Link href="/dashboard/drafts/new" className="btn btn--primary">
                Start a draft
              </Link>
            </div>
          ) : (
            <div className="tw-mt-8 tw-border-t tw-border-white/10">
              {drafts.map((d) => (
                <Link
                  key={d.id}
                  href={`/dashboard/drafts/${d.id}`}
                  className="tw-group tw-flex tw-flex-col tw-gap-2 tw-border-b tw-border-white/10 tw-py-5 tw-no-underline sm:tw-flex-row sm:tw-items-center sm:justify-between"
                >
                  <div>
                    <p className="tw-m-0 tw-text-lg tw-font-medium tw-transition-colors group-hover:tw-text-lime">
                      {d.title}
                    </p>
                    <p className="tw-mb-0 tw-mt-1 tw-text-[13px] tw-text-white/45">
                      {d.summary || "No summary yet."}
                    </p>
                  </div>
                  <div className="tw-flex tw-items-center tw-gap-4">
                    <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-2.5 tw-py-1 tw-text-[10.5px] tw-text-white/50">
                      {d.status}
                    </span>
                    <span className="tw-text-xs tw-text-white/30">
                      {new Date(d.updatedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                    </span>
                    <span aria-hidden="true" className="tw-text-white/30 group-hover:tw-text-lime">
                      →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
