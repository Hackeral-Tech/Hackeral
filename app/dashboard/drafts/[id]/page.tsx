import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { requireSession } from "@/lib/auth";
import { getDraft } from "@/lib/db";
import { deleteDraft, draftWithAi, updateDraft } from "../../actions";

export const metadata: Metadata = { title: "Draft · Hackeral" };

const input =
  "tw-h-12 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[15px] tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none";
const label = "tw-text-[13px] tw-font-medium tw-text-white/70";
const area =
  "tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-py-3 tw-text-[15px] tw-leading-relaxed tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none";

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, db } = await requireSession(`/dashboard/drafts/${id}`);
  if (!user) notFound();
  const draft = await getDraft(user.uid, id);
  if (!draft) notFound();

  let event: { code: string; title: string } | null = null;
  if (draft.eventId && db) {
    const snap = await db.collection("events").doc(draft.eventId).get();
    const data = snap.data();
    event = data ? { code: data.code, title: data.title } : null;
  }

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <div className="tw-mx-auto tw-w-full tw-max-w-[760px]">
            <Link href="/dashboard/drafts" className="tw-text-[13px] tw-text-white/45 hover:tw-text-lime">
              ← Drafts
            </Link>

            <div className="tw-mt-4 tw-flex tw-flex-col tw-gap-4 sm:tw-flex-row sm:tw-items-end sm:tw-justify-between">
              <div>
                <h1 className="tw-m-0 tw-font-display tw-text-[clamp(32px,4vw,46px)] tw-font-normal tw-leading-[1.05] tw-tracking-[-0.03em]">
                  {draft.title}
                </h1>
                <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-white/45">
                  {event ? (
                    <Link href={`/event/${event.code}`} className="tw-text-white/65 hover:tw-text-lime">
                      {event.title}
                    </Link>
                  ) : (
                    "Not linked to a call"
                  )}{" "}
                  · updated{" "}
                  {new Date(draft.updatedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                </p>
              </div>
              <form action={draftWithAi}>
                <input type="hidden" name="id" value={draft.id} />
                <button className="btn btn--secondary tw-whitespace-nowrap" type="submit">
                  Draft with AI
                </button>
              </form>
            </div>

            <form action={updateDraft} className="tw-mt-8 tw-grid tw-gap-5">
              <input type="hidden" name="id" value={draft.id} />

              <div className="tw-grid tw-gap-2">
                <label htmlFor="title" className={label}>
                  Project title
                </label>
                <input id="title" name="title" defaultValue={draft.title} required maxLength={120} className={input} />
              </div>

              <div className="tw-grid tw-gap-2">
                <label htmlFor="summary" className={label}>
                  One-line summary
                </label>
                <input id="summary" name="summary" defaultValue={draft.summary ?? ""} maxLength={240} className={input} />
              </div>

              <div className="tw-grid tw-gap-4 sm:tw-grid-cols-2">
                <div className="tw-grid tw-gap-2">
                  <label htmlFor="repo" className={label}>
                    Repository
                  </label>
                  <input id="repo" name="repo" type="url" defaultValue={draft.repoUrl ?? ""} className={input} />
                </div>
                <div className="tw-grid tw-gap-2">
                  <label htmlFor="demo" className={label}>
                    Demo
                  </label>
                  <input id="demo" name="demo" type="url" defaultValue={draft.demoUrl ?? ""} className={input} />
                </div>
              </div>

              <div className="tw-grid tw-gap-2">
                <label htmlFor="writeup" className={label}>
                  Write-up
                </label>
                <textarea id="writeup" name="writeup" rows={14} defaultValue={draft.writeup ?? ""} className={area} />
              </div>

              <div className="tw-grid tw-gap-2 sm:tw-max-w-[220px]">
                <label htmlFor="status" className={label}>
                  Status
                </label>
                <select id="status" name="status" defaultValue={draft.status} className={input}>
                  <option value="draft">Draft</option>
                  <option value="ready">Ready</option>
                  <option value="submitted">Submitted</option>
                </select>
              </div>

              <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 tw-pt-2">
                <button className="btn btn--primary" type="submit">
                  Save draft
                </button>
                <Link href="/dashboard/drafts" className="tw-text-sm tw-text-white/50 hover:tw-text-white">
                  Back to drafts
                </Link>
              </div>
            </form>

            <form action={deleteDraft} className="tw-mt-6 tw-border-t tw-border-white/10 tw-pt-5">
              <input type="hidden" name="id" value={draft.id} />
              <button
                type="submit"
                className="tw-cursor-pointer tw-border-0 tw-bg-transparent tw-text-xs tw-text-white/30 hover:tw-text-[#f5c76e]"
              >
                Delete this draft
              </button>
            </form>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
