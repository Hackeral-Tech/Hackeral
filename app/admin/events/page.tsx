import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { archiveEvent, approveEvent } from "./actions";
import CoverUpload from "@/app/components/CoverUpload";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Draft events · Hackeral admin" };

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ approved?: string; archived?: string }>;
}) {
  const { db } = await requireAdmin();
  if (!db) return null;
  const sp = await searchParams;

  const [snap, autoSnap] = await Promise.all([
    db.collection("events").where("status", "in", ["draft", "pending"]).get(),
    db.collection("events").where("auto", "==", true).limit(30).get(),
  ]);
  const events = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a: any, b: any) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))) as Array<Record<string, any>>;

  const autoPublished = autoSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((event: any) => event.status === "published")
    .sort((a: any, b: any) => String(b.publishedAt ?? "").localeCompare(String(a.publishedAt ?? "")))
    .slice(0, 12) as Array<Record<string, any>>;

  return (
    <div className="tw-relative">
        <div className="wrap">
          <div className="tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-4 tw-border-b tw-border-white/10 tw-pb-7">
            <div>
              <Link href="/admin" className="tw-text-[13px] tw-text-white/45 hover:tw-text-lime">← Moderation</Link>
              <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(34px,4vw,50px)] tw-font-normal tw-leading-[1.03] tw-tracking-[-0.04em]">
                Draft events
              </h1>
              <p className="tw-m-0 tw-max-w-[64ch] tw-text-sm tw-leading-relaxed tw-text-white/50">
                Nothing here is public. Check the details, link, location and dates, then publish.
              </p>
            </div>
            <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-3 tw-py-1 tw-text-xs tw-text-white/45">
              {events.length} waiting
            </span>
          </div>

          {(sp.approved || sp.archived) && (
            <p className="tw-mt-5 tw-rounded-lg tw-border tw-border-lime/25 tw-bg-lime/[0.06] tw-px-3 tw-py-2 tw-text-sm tw-text-lime">
              {sp.approved ? "Published. It is now in the public directory." : "Archived. It stays out of the directory."}
            </p>
          )}

          <div className="tw-mt-7 tw-grid tw-gap-3">
            {events.length === 0 && (
              <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-6 tw-text-sm tw-text-white/40">
                No draft events. New organiser submissions and discovered pages wait in the moderation queue.
              </p>
            )}
            {events.map((e) => (
              <article key={e.id} className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
                <div className="tw-flex tw-flex-col tw-gap-4 md:tw-flex-row md:tw-items-start md:tw-justify-between">
                  <div className="tw-min-w-0">
                    <p className="tw-m-0 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                      {e.status} · {e.source ?? "manual"} · created{" "}
                      {e.createdAt ? new Date(e.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" }) : "unknown"}
                    </p>
                    <h2 className="tw-mb-1 tw-mt-1 tw-text-xl tw-font-medium">{e.title}</h2>
                    <p className="tw-m-0 tw-text-[13px] tw-text-white/55">
                      {e.organizer?.name ?? "No organiser"} · {e.city}
                      {e.state ? `, ${e.state}` : ""} · {e.country ?? "NG"} · {String(e.format).toLowerCase()}
                    </p>
                    <p className="tw-mb-0 tw-mt-1 tw-text-[13px] tw-text-white/45">
                      {e.start} → {e.end} · closes {e.deadline}
                    </p>
                    {e.applyUrl && (
                      <a href={e.applyUrl} target="_blank" rel="noreferrer" className="tw-mt-1 tw-inline-block tw-break-all tw-text-xs tw-text-white/50 tw-underline">
                        {e.applyUrl}
                      </a>
                    )}
                    <CoverUpload eventId={e.id} current={e.coverUrl ?? null} />
                  </div>

                  <div className="tw-flex tw-flex-none tw-gap-2">
                    <form action={approveEvent}>
                      <input type="hidden" name="id" value={e.id} />
                      <button className="btn btn--primary tw-h-9 tw-px-4 tw-text-[12px]" type="submit">Approve & publish</button>
                    </form>
                    <form action={archiveEvent}>
                      <input type="hidden" name="id" value={e.id} />
                      <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Archive</button>
                    </form>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="tw-mt-14 tw-border-t tw-border-white/10 tw-pt-8">
            <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-3">
              <div>
                <h2 className="tw-m-0 tw-text-lg tw-font-medium">Auto-published calls</h2>
                <p className="tw-mb-0 tw-mt-1 tw-max-w-[62ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
                  The engine verified these and put them live. You are not asked to approve them; archive anything
                  that slipped through.
                </p>
              </div>
              <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-3 tw-py-1 tw-text-xs tw-text-white/45">
                {autoPublished.length} shown
              </span>
            </div>

            <div className="tw-mt-5 tw-grid tw-gap-3">
              {autoPublished.length === 0 && (
                <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-6 tw-text-sm tw-text-white/40">
                  Nothing auto-published yet. The engine writes its first run to the discovery log.
                </p>
              )}
              {autoPublished.map((e) => (
                <article key={e.id} className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
                  <div className="tw-flex tw-flex-col tw-gap-4 md:tw-flex-row md:tw-items-start md:tw-justify-between">
                    <div className="tw-min-w-0">
                      <p className="tw-m-0 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                        engine · confidence {Math.round(Number(e.confidence ?? 0) * 100)}% ·{" "}
                        {e.city === "Remote" ? "Remote" : e.city}
                      </p>
                      <Link href={`/event/${e.code}`} className="tw-mt-1 tw-block tw-text-lg tw-font-medium hover:tw-text-lime">
                        {e.title}
                      </Link>
                      <p className="tw-mb-0 tw-mt-1 tw-text-[13px] tw-text-white/45">
                        {e.start} → {e.end} · closes {e.deadline}
                      </p>
                      {e.sourceUrl && (
                        <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="tw-mt-1 tw-inline-block tw-break-all tw-text-[11px] tw-text-white/35 tw-underline">
                          {e.sourceUrl}
                        </a>
                      )}
                    </div>
                    <form action={archiveEvent} className="tw-flex tw-flex-none">
                      <input type="hidden" name="id" value={e.id} />
                      <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Archive</button>
                    </form>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
  );
}
