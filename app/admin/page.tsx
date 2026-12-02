import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { requireAdmin } from "@/lib/auth";
import { approveIngestion, approveSubmission, ingestUrl, rejectIngestion, rejectSubmission } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Moderation · Hackeral" };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ approved?: string; queued?: string; rejected?: string; error?: string }>;
}) {
  const { db } = await requireAdmin();
  if (!db) return null;
  const sp = await searchParams;

  const [subsSnap, itemsSnap] = await Promise.all([
    db.collection("submissions").where("status", "==", "new").get(),
    db.collection("ingestionItems").where("status", "==", "new").get(),
  ]);

  const submissions = subsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, any>>;
  const items = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, any>>;
  submissions.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
  items.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));

  const notices = [
    sp.approved ? `Published. Code /event/${sp.approved}.` : null,
    sp.queued ? "Extracted and queued. Review it below." : null,
    sp.rejected ? "Item rejected." : null,
    sp.error ? `Could not complete: ${decodeURIComponent(sp.error)}` : null,
  ].filter(Boolean) as string[];

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <header className="tw-flex tw-flex-col tw-gap-4 tw-border-b tw-border-white/10 tw-pb-7 md:tw-flex-row md:tw-items-end md:tw-justify-between">
            <div>
              <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/45">
                <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
                Admin
              </p>
              <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(36px,4.2vw,52px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
                Moderation
              </h1>
              <p className="tw-m-0 tw-text-sm tw-text-white/45">
                {submissions.length} submissions · {items.length} ingested · nothing publishes without a review.
              </p>
            </div>
            <div className="tw-flex tw-flex-wrap tw-gap-3">
              <Link href="/admin/events" className="btn btn--secondary">Drafts</Link>
              <Link href="/admin/discover" className="btn btn--primary">Discover</Link>
              <Link href="/hackathons" className="btn btn--secondary">View site</Link>
            </div>
          </header>

          {notices.length > 0 && (
            <div className="tw-mt-6 tw-grid tw-gap-2">
              {notices.map((n) => (
                <p key={n} className="tw-m-0 tw-rounded-lg tw-border tw-border-lime/25 tw-bg-lime/[0.06] tw-px-3 tw-py-2 tw-sm tw-text-lime">
                  {n}
                </p>
              ))}
            </div>
          )}

          <section className="tw-mt-8 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.025] tw-p-5">
            <h2 className="tw-m-0 tw-text-lg tw-font-medium">Pull from the web</h2>
            <p className="tw-mb-4 tw-mt-1 tw-max-w-[64ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
              Paste a hackathon page. Gemini extracts one event and queues it; a human approves it.
            </p>
            <form action={ingestUrl} className="tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row">
              <input
                name="url"
                type="url"
                required
                placeholder="https://organiser.example/hackathon"
                className="tw-h-11 tw-flex-1 tw-rounded-full tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-sm tw-text-white placeholder:tw-text-white/30 focus:tw-outline-none"
              />
              <button className="btn btn--primary" type="submit">Extract & queue</button>
            </form>
          </section>

          <div className="tw-mt-8 tw-grid tw-grid-cols-1 tw-gap-6 lg:tw-grid-cols-2">
            <section>
              <h2 className="tw-mb-3 tw-mt-0 tw-text-lg tw-font-medium">
                Organiser submissions <span className="tw-text-white/30">({submissions.length})</span>
              </h2>
              <div className="tw-grid tw-gap-3">
                {submissions.length === 0 && (
                  <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-5 tw-text-sm tw-text-white/40">No submissions waiting.</p>
                )}
                {submissions.map((sub) => {
                  const p = (sub.payload ?? {}) as Record<string, string>;
                  return (
                    <article key={sub.id} className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-4">
                      <p className="tw-m-0 tw-text-[15px] tw-font-medium">{p.hackathon}</p>
                      <p className="tw-mb-0 tw-mt-1 tw-text-xs tw-text-white/40">{sub.organiserName} · {sub.email}</p>
                      <p className="tw-mb-0 tw-mt-2 tw-text-[13px] tw-text-white/60">
                        {p.city} · {p.start} → {p.end} · closes {p.deadline} · {p.format}
                      </p>
                      {p.link && (
                        <a href={p.link} target="_blank" rel="noreferrer" className="tw-mt-1 tw-inline-block tw-break-all tw-text-xs tw-text-white/50 tw-underline">
                          {p.link}
                        </a>
                      )}
                      {p.notes && <p className="tw-mb-0 tw-mt-2 tw-text-xs tw-text-white/40">{p.notes}</p>}
                      <div className="tw-mt-3 tw-flex tw-gap-2">
                        <form action={approveSubmission}>
                          <input type="hidden" name="id" value={sub.id} />
                          <button className="btn btn--primary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Approve</button>
                        </form>
                        <form action={rejectSubmission}>
                          <input type="hidden" name="id" value={sub.id} />
                          <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Reject</button>
                        </form>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="tw-mb-3 tw-mt-0 tw-text-lg tw-font-medium">
                Web queue <span className="tw-text-white/30">({items.length})</span>
              </h2>
              <div className="tw-grid tw-gap-3">
                {items.length === 0 && (
                  <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-5 tw-text-sm tw-text-white/40">Nothing ingested yet.</p>
                )}
                {items.map((item) => {
                  const p = (item.parsed ?? {}) as Record<string, any>;
                  return (
                    <article key={item.id} className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-4">
                      <div className="tw-flex tw-items-start tw-justify-between tw-gap-3">
                        <p className="tw-m-0 tw-text-[15px] tw-font-medium">{p.title}</p>
                        <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-2 tw-py-0.5 tw-text-[10px] tw-text-white/40">
                          {Math.round((Number(item.confidence) || 0) * 100)}%
                        </span>
                      </div>
                      <p className="tw-mb-0 tw-mt-1 tw-text-xs tw-text-white/40">
                        {p.city} · {p.start} → {p.end} · closes {p.deadline}
                      </p>
                      {item.url && (
                        <a href={item.url} target="_blank" rel="noreferrer" className="tw-mt-1 tw-inline-block tw-break-all tw-text-[11px] tw-text-white/35 tw-underline">
                          {item.url}
                        </a>
                      )}
                      <div className="tw-mt-3 tw-flex tw-gap-2">
                        <form action={approveIngestion}>
                          <input type="hidden" name="id" value={item.id} />
                          <button className="btn btn--primary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Approve</button>
                        </form>
                        <form action={rejectIngestion}>
                          <input type="hidden" name="id" value={item.id} />
                          <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Reject</button>
                        </form>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
