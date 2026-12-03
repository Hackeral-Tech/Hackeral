import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import AddToCalendar from "@/app/components/AddToCalendar";
import CopyLink from "@/app/components/CopyLink";
import StatusBadge from "@/app/components/StatusBadge";
import { getSession } from "@/lib/auth";
import { getEventByCode, getEventIdByCode, getPrepTasks, getSavedEvent } from "@/lib/db";
import { dateRange, durationLabel, eventPath, eventState, longDate } from "@/lib/events";
import { moveStage, saveEvent, togglePrepTask, unsaveEvent } from "./actions";

type Props = { params: Promise<{ code: string }> };

const STAGES = [
  ["interested", "Interested"],
  ["preparing", "Preparing"],
  ["submitted", "Submitted"],
  ["shortlisted", "Shortlisted"],
  ["won", "Won"],
  ["lost", "Lost"],
] as const;

const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://hackeral.tech").replace(/\/$/, "");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const event = await getEventByCode(code);
  if (!event) return { title: "Hackathon not found · Hackeral" };
  const description = `${event.summary} ${event.city}, ${dateRange(event.start, event.end)}. Applications close ${longDate(event.deadline)}.`;
  const image = event.coverUrl || "/og.jpg";
  return {
    title: `${event.title} · Hackeral`,
    description,
    alternates: { canonical: `/event/${event.code}` },
    openGraph: {
      type: "website",
      title: `${event.title} · Hackeral`,
      description,
      url: `/event/${event.code}`,
      images: [{ url: image, width: 1200, height: 630, alt: `${event.title}, ${event.city}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${event.title} · Hackeral`,
      description,
      images: [image],
    },
  };
}

export default async function Page({ params }: Props) {
  const { code } = await params;
  const event = await getEventByCode(code);
  if (!event) notFound();

  const state = eventState(event);
  const canApply = Boolean(event.applyUrl) && ["open", "closing", "live"].includes(state.kind);
  const session = await getSession();
  const eventId = session.user ? await getEventIdByCode(code) : null;
  const saved = session.user && eventId ? await getSavedEvent(session.user.uid, eventId) : null;
  const tasks =
    session.user && eventId
      ? (await getPrepTasks(session.user.uid)).filter((t) => t.eventId === eventId)
      : [];

  const url = `${base}${eventPath(event)}/`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.summary,
    startDate: event.start,
    endDate: event.end,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode:
      event.format === "Remote"
        ? "https://schema.org/OnlineEventAttendanceMode"
        : "https://schema.org/OfflineEventAttendanceMode",
    image: [event.coverUrl ? `${base}${event.coverUrl.startsWith("/") ? "" : "/"}${event.coverUrl}` : `${base}/og.jpg`],
    url,
    location:
      event.format === "Remote"
        ? { "@type": "VirtualLocation", url: event.venue }
        : {
            "@type": "Place",
            name: event.venue,
            address: {
              "@type": "PostalAddress",
              addressLocality: event.city,
              addressRegion: event.state,
              addressCountry: "NG",
            },
          },
    organizer: {
      "@type": "Organization",
      name: event.organizer.name,
      url: `${base}/organisers/${event.organizer.slug}/`,
    },
  };

  return (
    <>
      <SiteHeader />
      <main
        id="top"
        className="tw-relative tw-pt-[calc(var(--nav)+88px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+120px)]"
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        <div className="wrap">
          <nav className="tw-mb-8 tw-flex tw-items-center tw-gap-2 tw-text-[13px] tw-text-white/45">
            <Link href="/hackathons" className="tw-no-underline hover:tw-text-white">
              Hackathons
            </Link>
            <span className="tw-opacity-50">/</span>
            <span className="tw-text-white/70">{event.city}</span>
            <span className="tw-ml-auto tw-font-mono tw-text-[11px] tw-text-white/35">
              /{event.code}
            </span>
          </nav>

          <div className="tw-grid tw-grid-cols-1 tw-gap-12 lg:tw-grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:tw-gap-16">
            <article>
              <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
                <StatusBadge state={state} />
                <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/55">
                  {durationLabel(event.start, event.end)} · {event.format} · {event.city}
                </p>
              </div>
              <h1 className="tw-mb-5 tw-mt-4 tw-max-w-[15ch] tw-font-display tw-text-[clamp(38px,4.6vw,62px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
                {event.title}
              </h1>
              <p className="tw-m-0 tw-max-w-[56ch] tw-text-[20px] tw-leading-relaxed tw-text-white/75">
                {event.summary}
              </p>

              {event.coverUrl && (
                <figure className="tw-m-0 tw-mt-6 tw-overflow-hidden tw-rounded-2xl tw-border tw-border-white/10">
                  {/* The organiser's own flyer, served from wherever they published it. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={event.coverUrl}
                    alt={`${event.title} flyer`}
                    className="tw-h-auto tw-w-full tw-object-cover"
                    loading="lazy"
                  />
                </figure>
              )}

              <div className="tw-mt-4 tw-flex tw-flex-wrap tw-gap-2">
                {event.tracks.map((t) => (
                  <span
                    key={t}
                    className="tw-inline-flex tw-h-[26px] tw-items-center tw-rounded-full tw-border tw-border-white/10 tw-px-2.5 tw-text-xs tw-text-white/55"
                  >
                    {t}
                  </span>
                ))}
              </div>

              <section className="tw-mt-12 tw-border-t tw-border-white/10 tw-pt-6">
                <h2 className="tw-mb-3 tw-mt-0 tw-text-xl tw-font-medium tw-tracking-[-0.01em]">
                  About the call
                </h2>
                {event.description.map((p) => (
                  <p
                    key={p}
                    className="tw-mb-3 tw-mt-0 tw-max-w-[62ch] tw-text-base tw-leading-relaxed tw-text-white/70 last:tw-mb-0"
                  >
                    {p}
                  </p>
                ))}
              </section>

              <section className="tw-mt-12 tw-border-t tw-border-white/10 tw-pt-6">
                <h2 className="tw-mb-3 tw-mt-0 tw-text-xl tw-font-medium tw-tracking-[-0.01em]">
                  How it runs
                </h2>
                <ol className="tw-m-0 tw-grid tw-list-none tw-p-0">
                  {event.schedule.map((day, i) => (
                    <li
                      key={day.label}
                      className={`tw-grid tw-gap-x-5 tw-gap-y-1 tw-py-3 md:tw-grid-cols-[116px_minmax(0,1fr)] ${
                        i === 0 ? "tw-pt-0" : "tw-border-t tw-border-white/10"
                      }`}
                    >
                      <span className="tw-font-mono tw-text-[11.5px] tw-text-white/45">{day.label}</span>
                      <p className="tw-m-0 tw-text-[15px] tw-leading-normal tw-text-white/70">
                        {day.detail}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="tw-mt-12 tw-border-t tw-border-white/10 tw-pt-6">
                <h2 className="tw-mb-3 tw-mt-0 tw-text-xl tw-font-medium tw-tracking-[-0.01em]">
                  Who can enter
                </h2>
                <p className="tw-m-0 tw-max-w-[62ch] tw-text-base tw-leading-relaxed tw-text-white/70">
                  {event.eligibility}
                </p>
              </section>

              <section className="tw-mt-12 tw-border-t tw-border-white/10 tw-pt-6">
                <h2 className="tw-mb-4 tw-mt-0 tw-text-xl tw-font-medium tw-tracking-[-0.01em]">
                  Organiser
                </h2>
                <div className="tw-flex tw-flex-col tw-gap-4 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
                  <div>
                    <p className="tw-m-0 tw-text-xl tw-font-medium">{event.organizer.name}</p>
                    <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-white/55">{event.organizer.bio}</p>
                  </div>
                  <Link
                    href={`/organisers/${event.organizer.slug}`}
                    className="tw-whitespace-nowrap tw-text-sm tw-text-white/80 tw-underline tw-underline-offset-4 hover:tw-text-lime"
                  >
                    Organiser profile →
                  </Link>
                </div>
              </section>
            </article>

            <aside className="tw-order-first lg:tw-order-none">
              <div className="tw-relative tw-overflow-hidden tw-rounded-2xl tw-border tw-border-white/[0.14] tw-bg-gradient-to-br tw-from-white/[0.09] tw-to-white/[0.025] tw-p-6 tw-shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] tw-backdrop-blur-xl">
                <StatusBadge state={state} />
                <p className="tw-mb-0 tw-mt-4 tw-font-mono tw-text-xs tw-text-white/55">
                  Applications close
                </p>
                <p className="tw-mb-5 tw-mt-2 tw-font-display tw-text-[34px] tw-font-normal tw-leading-none tw-tracking-[-0.03em]">
                  {longDate(event.deadline)}
                </p>
                {canApply && (
                  <a
                    className="btn btn--primary tw-mb-2 tw-w-full"
                    href={event.applyUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Apply with the organiser
                    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                      <path className="m-arrow__stem" d="M1 6h8" />
                      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                    </svg>
                  </a>
                )}
                <AddToCalendar event={event} primary={!canApply} />

                {session.user ? (
                  saved ? (
                    <div className="tw-mt-2">
                      <form action={moveStage} className="tw-flex tw-items-center tw-gap-2">
                        <input type="hidden" name="code" value={code} />
                        <select
                          name="stage"
                          defaultValue={saved.stage}
                          aria-label="Tracker stage"
                          className="tw-h-11 tw-w-full tw-rounded-full tw-border tw-border-white/15 tw-bg-[#141614] tw-px-4 tw-text-sm tw-text-white/85 focus:tw-outline-none"
                        >
                          {STAGES.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <button className="btn btn--secondary tw-px-4" type="submit">
                          Update
                        </button>
                      </form>
                      <form action={unsaveEvent}>
                        <input type="hidden" name="code" value={code} />
                        <button
                          type="submit"
                          className="tw-mt-2 tw-w-full tw-cursor-pointer tw-border-0 tw-bg-transparent tw-text-left tw-text-xs tw-text-white/45 hover:tw-text-white/75"
                        >
                          Remove from tracker
                        </button>
                      </form>
                    </div>
                  ) : (
                    <form action={saveEvent} className="tw-mt-2">
                      <input type="hidden" name="code" value={code} />
                      <button className="btn btn--secondary tw-w-full" type="submit">
                        Save to tracker
                      </button>
                    </form>
                  )
                ) : (
                  <Link
                    className="btn btn--secondary tw-mt-2 tw-w-full"
                    href={`/login?next=/event/${code}/`}
                  >
                    Sign in to track
                  </Link>
                )}

                <CopyLink path={eventPath(event)} />
                <dl className="tw-mb-0 tw-mt-5">
                  {[
                    ["Dates", dateRange(event.start, event.end)],
                    ["City", event.city],
                    ["Format", event.format],
                    ["Team", `${event.teamSize} people`],
                    ["Prize", event.prize],
                  ].map(([k, v]) => (
                    <div
                      key={k}
                      className="tw-flex tw-items-baseline tw-justify-between tw-gap-4 tw-border-t tw-border-white/10 tw-py-2.5 tw-text-sm"
                    >
                      <dt className="tw-text-white/45">{k}</dt>
                      <dd className="tw-m-0 tw-text-right">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="tw-mb-0 tw-mt-4 tw-text-[12.5px] tw-leading-relaxed tw-text-white/45">
                  {canApply
                    ? "The apply link opens the organiser's own site."
                    : "Applications are handled by the organiser."}{" "}
                  <Link
                    href={`/organisers/${event.organizer.slug}`}
                    className="tw-text-white/70 tw-underline tw-underline-offset-2 hover:tw-text-lime"
                  >
                    View profile
                  </Link>
                </p>
              </div>

              {saved && tasks.length > 0 && (
                <div className="tw-mt-4 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.025] tw-p-5">
                  <p className="tw-m-0 tw-font-mono tw-text-xs tw-text-white/45">Preparation</p>
                  <ul className="tw-mt-2 tw-grid tw-list-none tw-p-0">
                    {tasks.map((task) => (
                      <li key={task.id} className="tw-border-t tw-border-white/10 first:tw-border-t-0">
                        <form action={togglePrepTask}>
                          <input type="hidden" name="task" value={task.id} />
                          <input type="hidden" name="done" value={task.done ? "1" : "0"} />
                          <input type="hidden" name="code" value={code} />
                          <button
                            type="submit"
                            className="tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-gap-3 tw-border-0 tw-bg-transparent tw-py-2.5 tw-text-left tw-text-sm"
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
                            <span className={task.done ? "tw-text-white/35 tw-line-through" : "tw-text-white/80"}>
                              {task.label}
                            </span>
                          </button>
                        </form>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`/dashboard/drafts/new?event=${code}`}
                    className="tw-mt-3 tw-inline-block tw-text-sm tw-text-white/70 tw-underline tw-underline-offset-4 hover:tw-text-lime"
                  >
                    Start a project draft →
                  </Link>
                </div>
              )}

              <p className="tw-mb-0 tw-mt-4 tw-font-mono tw-text-[11px] tw-text-white/35">
                hackeral.tech/event/{event.code}
              </p>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
