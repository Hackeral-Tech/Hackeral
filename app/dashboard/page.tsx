export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { requireSession } from "@/lib/auth";
import { getDrafts, getPrepTasks, getSavedEvents } from "@/lib/db";
import { shortDate } from "@/lib/events";
import { moveStage, togglePrepTask, unsaveEvent } from "@/app/event/[code]/actions";

export const metadata: Metadata = {
  title: "Your desk · Hackeral",
  description: "Saved hackathons, preparation checklists and project drafts.",
};

const STAGES = [
  ["interested", "Interested"],
  ["preparing", "Preparing"],
  ["submitted", "Submitted"],
  ["shortlisted", "Shortlisted"],
  ["won", "Won"],
  ["lost", "Lost"],
] as const;

const stageLabel = (value: string) => STAGES.find(([k]) => k === value)?.[1] ?? value;

export default async function DashboardPage() {
  const { user, profile, db } = await requireSession("/dashboard");
  if (!db || !user) return null;

  const [saved, tasks, drafts] = await Promise.all([
    getSavedEvents(user.uid),
    getPrepTasks(user.uid),
    getDrafts(user.uid),
  ]);

  const tasksFor = (id?: string) => (id ? tasks.filter((t) => t.eventId === id) : []);
  const done = tasks.filter((t) => t.done).length;
  const preparing = saved.filter((s) => s.stage === "interested" || s.stage === "preparing").length;

  const stats = [
    ["Tracked calls", String(saved.length)],
    ["In preparation", String(preparing)],
    ["Tasks done", `${done}/${tasks.length}`],
    ["Drafts", String(drafts.length)],
  ];

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <header className="tw-flex tw-flex-col tw-gap-5 tw-border-b tw-border-white/10 tw-pb-8 md:tw-flex-row md:tw-items-end md:tw-justify-between">
            <div>
              <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/45">
                <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
                Your desk
              </p>
              <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(38px,4.4vw,56px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
                Keep the weekend moving
              </h1>
              <p className="tw-m-0 tw-max-w-[52ch] tw-text-base tw-leading-relaxed tw-text-white/55">
                {profile?.fullName || user.email} · saved calls, prep and drafts in one place.
              </p>
            </div>
            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
              <Link href="/hackathons" className="btn btn--secondary">
                Browse calls
              </Link>
              <Link href="/dashboard/drafts/new" className="btn btn--primary">
                New draft
              </Link>
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="tw-cursor-pointer tw-border-0 tw-bg-transparent tw-text-[13px] tw-text-white/40 hover:tw-text-white/75"
                >
                  Sign out
                </button>
              </form>
            </div>
          </header>

          <div className="tw-mt-8 tw-grid tw-grid-cols-2 tw-gap-3 md:tw-grid-cols-4">
            {stats.map(([label, value]) => (
              <div
                key={label}
                className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.025] tw-px-4 tw-py-3"
              >
                <p className="tw-m-0 tw-font-display tw-text-[26px] tw-font-normal tw-leading-none tw-tracking-[-0.03em]">
                  {value}
                </p>
                <p className="tw-mb-0 tw-mt-1.5 tw-text-[11.5px] tw-text-white/40">{label}</p>
              </div>
            ))}
          </div>

          <div className="tw-mt-10 tw-grid tw-grid-cols-1 tw-gap-8 lg:tw-grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <section>
              <div className="tw-mb-4 tw-flex tw-items-baseline tw-justify-between">
                <h2 className="tw-m-0 tw-text-xl tw-font-medium">Tracker</h2>
                <span className="tw-text-xs tw-text-white/35">{saved.length} saved</span>
              </div>

              {saved.length === 0 ? (
                <div className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-8">
                  <p className="tw-m-0 tw-text-base tw-text-white/70">Nothing saved yet.</p>
                  <p className="tw-mb-5 tw-mt-2 tw-max-w-[46ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
                    Open a call and save it. Hackeral adds a preparation checklist and keeps the deadline on your desk.
                  </p>
                  <Link href="/hackathons" className="btn btn--primary">
                    Find a call
                  </Link>
                </div>
              ) : (
                <div className="tw-grid tw-gap-3">
                  {saved.map((row) => {
                    const e = row.event;
                    const eventTasks = tasksFor(e.id);
                    return (
                      <article
                        key={e.code}
                        className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-gradient-to-br tw-from-white/[0.045] tw-to-white/[0.015] tw-p-5"
                      >
                        <div className="tw-flex tw-flex-col tw-gap-4 sm:tw-flex-row sm:tw-items-start sm:tw-justify-between">
                          <div>
                            <p className="tw-m-0 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                              /{e.code} · {stageLabel(row.stage)}
                            </p>
                            <Link
                              href={`/event/${e.code}`}
                              className="tw-mt-1 tw-block tw-text-lg tw-font-medium hover:tw-text-lime"
                            >
                              {e.title}
                            </Link>
                            <p className="tw-mb-0 tw-mt-1 tw-text-[13px] tw-text-white/45">
                              {e.city} · closes {shortDate(e.deadline)}
                            </p>
                          </div>

                          <form action={moveStage} className="tw-flex tw-items-center tw-gap-2">
                            <input type="hidden" name="code" value={e.code} />
                            <select
                              name="stage"
                              defaultValue={row.stage}
                              aria-label={`Stage for ${e.title}`}
                              className="tw-h-9 tw-rounded-full tw-border tw-border-white/15 tw-bg-[#141614] tw-px-3 tw-text-[12.5px] tw-text-white/80 focus:tw-outline-none"
                            >
                              {STAGES.map(([value, label]) => (
                                <option key={value} value={value}>
                                  {label}
                                </option>
                              ))}
                            </select>
                            <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">
                              Move
                            </button>
                          </form>
                        </div>

                        {eventTasks.length > 0 && (
                          <ul className="tw-mt-4 tw-grid tw-list-none tw-border-t tw-border-white/10 tw-pt-1 tw-p-0">
                            {eventTasks.map((task) => (
                              <li key={task.id}>
                                <form action={togglePrepTask}>
                                  <input type="hidden" name="task" value={task.id} />
                                  <input type="hidden" name="done" value={task.done ? "1" : "0"} />
                                  <input type="hidden" name="code" value={e.code} />
                                  <button
                                    type="submit"
                                    className="tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-gap-3 tw-border-0 tw-bg-transparent tw-py-2 tw-text-left tw-text-[13.5px]"
                                  >
                                    <span
                                      className={`tw-grid tw-h-4 tw-w-4 tw-flex-none tw-place-items-center tw-rounded-full tw-border tw-text-[10px] ${
                                        task.done
                                          ? "tw-border-lime tw-bg-lime tw-text-ink"
                                          : "tw-border-white/25 tw-text-transparent"
                                      }`}
                                    >
                                      ✓
                                    </span>
                                    <span className={task.done ? "tw-text-white/30 tw-line-through" : "tw-text-white/70"}>
                                      {task.label}
                                    </span>
                                  </button>
                                </form>
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="tw-mt-3 tw-flex tw-items-center tw-justify-between">
                          <Link
                            href={`/dashboard/drafts/new?event=${e.code}`}
                            className="tw-text-[12.5px] tw-text-white/55 tw-underline tw-underline-offset-4 hover:tw-text-lime"
                          >
                            Start a draft →
                          </Link>
                          <form action={unsaveEvent}>
                            <input type="hidden" name="code" value={e.code} />
                            <button
                              type="submit"
                              className="tw-cursor-pointer tw-border-0 tw-bg-transparent tw-text-[11.5px] tw-text-white/30 hover:tw-text-white/60"
                            >
                              Remove
                            </button>
                          </form>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <aside className="tw-grid tw-content-start tw-gap-6">
              <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
                <div className="tw-mb-3 tw-flex tw-items-baseline tw-justify-between">
                  <h2 className="tw-m-0 tw-text-lg tw-font-medium">Drafts</h2>
                  <Link href="/dashboard/drafts" className="tw-text-xs tw-text-white/45 hover:tw-text-lime">
                    All
                  </Link>
                </div>
                {drafts.length === 0 ? (
                  <p className="tw-m-0 tw-text-sm tw-leading-relaxed tw-text-white/45">
                    No drafts yet. Start one from a saved call and it stays here.
                  </p>
                ) : (
                  <div>
                    {drafts.slice(0, 4).map((d) => (
                      <Link
                        key={d.id}
                        href={`/dashboard/drafts/${d.id}`}
                        className="tw-block tw-border-t tw-border-white/10 tw-py-3 first:tw-border-t-0 first:tw-pt-0"
                      >
                        <p className="tw-m-0 tw-text-sm tw-font-medium tw-text-white/80">{d.title}</p>
                        <p className="tw-mb-0 tw-mt-1 tw-text-[11.5px] tw-text-white/35">
                          {d.status} · {new Date(d.updatedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
                <p className="tw-m-0 tw-font-mono tw-text-xs tw-text-white/40">Next deadline</p>
                {saved.length > 0 ? (
                  <>
                    <p className="tw-mb-1 tw-mt-2 tw-text-lg tw-font-medium">
                      {[...saved].sort((a, b) => a.event.deadline.localeCompare(b.event.deadline))[0].event.title}
                    </p>
                    <p className="tw-m-0 tw-text-sm tw-text-white/45">
                      Closes {shortDate([...saved].sort((a, b) => a.event.deadline.localeCompare(b.event.deadline))[0].event.deadline)}
                    </p>
                  </>
                ) : (
                  <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-white/45">Save a call to see it here.</p>
                )}
              </section>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
