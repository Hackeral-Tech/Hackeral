import type { Metadata } from "next";
import Link from "next/link";

const START_UTC = "20261215T200000Z"; // 9:00 PM WAT is 20:00 UTC
const END_UTC = "20261215T210000Z";

const calendarUrl =
  "https://calendar.google.com/calendar/render?action=TEMPLATE" +
  `&text=${encodeURIComponent("Win your first hackathon, and where to find it")}` +
  `&dates=${START_UTC}/${END_UTC}` +
  `&details=${encodeURIComponent("A live session from Hackeral: how to pick, build and submit, and where to find every hackathon in Nigeria.")}` +
  `&location=${encodeURIComponent("Online")}`;

export const metadata: Metadata = {
  title: "Win your first hackathon · Live session",
  description:
    "A live Hackeral session on picking the right hackathon, building a team that ships, and submitting one link judges can open. Tuesday, 15 December 2026, 9 PM WAT.",
};

const agenda = [
  ["01", "Pick the right hackathon", "Match the call to the skills you actually have, not to the size of the prize."],
  ["02", "Build a team that ships", "Who does what, how much scope is real, and how to finish before the clock stops."],
  ["03", "Submit one link judges can open", "Repository, demo and write-up on a page that works without an account."],
];

export default function ConferencePage() {
  return (
    <main className="tw-relative tw-pt-[calc(var(--nav)+56px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+84px)]">
      <div className="wrap">
        <div className="tw-mx-auto tw-max-w-[780px]">
          <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-[11px] tw-uppercase tw-tracking-[0.18em] tw-text-white/45">
            <i className="tw-h-1.5 tw-w-1.5 tw-rounded-full tw-bg-lime" aria-hidden="true" />
            Live session
            <span className="tw-text-white/20">·</span>
            Hackeral Community
          </p>

          <h1 className="tw-mb-5 tw-mt-5 tw-font-display tw-text-[clamp(38px,5.4vw,64px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
            Win your first hackathon, <span className="tw-text-lime">and where to find it</span>
          </h1>

          <p className="tw-m-0 tw-max-w-[56ch] tw-text-[18px] tw-leading-relaxed tw-text-white/60">
            How to pick, build and submit — and where to find every hackathon in Nigeria.
          </p>

          <div className="tw-mt-8 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
            <a className="btn btn--primary" href={calendarUrl} target="_blank" rel="noreferrer">
              Add to calendar
              <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path className="m-arrow__stem" d="M1 6h8" />
                <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
              </svg>
            </a>
            <Link className="btn btn--secondary" href="/hackathons">
              See what&rsquo;s open
            </Link>
          </div>

          <dl className="tw-mt-10 tw-grid tw-gap-4 sm:tw-grid-cols-3">
            {[
              ["Date", "Tuesday, 15 December 2026"],
              ["Time", "9:00 PM WAT"],
              ["Where", "Online — link posted before the session"],
            ].map(([term, value]) => (
              <div key={term} className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.03] tw-px-4 tw-py-3">
                <dt className="tw-m-0 tw-font-mono tw-text-[9.5px] tw-uppercase tw-tracking-[0.16em] tw-text-white/35">
                  {term}
                </dt>
                <dd className="tw-m-0 tw-mt-1.5 tw-text-[13.5px] tw-leading-snug tw-text-white/85">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="tw-mt-12 tw-h-px tw-w-full tw-bg-white/10" />

          <h2 className="tw-mb-3 tw-mt-12 tw-font-display tw-text-[clamp(24px,2.6vw,32px)] tw-font-normal tw-tracking-[-0.03em]">
            Inside the session
          </h2>

          <ol className="tw-m-0 tw-grid tw-list-none tw-gap-0 tw-p-0">
            {agenda.map(([number, title, body]) => (
              <li
                key={number}
                className="tw-grid tw-grid-cols-[44px_1fr] tw-gap-4 tw-border-b tw-border-white/[0.07] tw-py-5"
              >
                <span className="tw-font-mono tw-text-[11px] tw-text-lime/70">{number}</span>
                <div>
                  <h3 className="tw-m-0 tw-text-[16px] tw-font-medium tw-text-white/90">{title}</h3>
                  <p className="tw-mb-0 tw-mt-1 tw-text-[14px] tw-leading-relaxed tw-text-white/50">{body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="tw-mt-12 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.03] tw-p-6 md:tw-p-8">
            <p className="tw-m-0 tw-text-[15.5px] tw-leading-relaxed tw-text-white/70">
              Most first-timers don&rsquo;t lose on skill. They lose on picking the wrong hackathon,
              building a team that can&rsquo;t ship, or submitting something judges can&rsquo;t open.
              Join live as I break down all three — and show where to find every hackathon in
              Nigeria while it is still open.
            </p>
            <p className="tw-mb-0 tw-mt-5 tw-font-mono tw-text-[11px] tw-uppercase tw-tracking-[0.16em] tw-text-lime/80">
              Bring a teammate. See you there.
            </p>
          </div>

          <p className="tw-mb-0 tw-mt-8 tw-text-[13px] tw-text-white/35">
            The meeting link is posted in the community before 9 PM.{" "}
            <Link href="/hackathons" className="tw-text-white/70 tw-underline tw-underline-offset-4 hover:tw-text-lime">
              Browse open calls
            </Link>{" "}
            while you wait.
          </p>
        </div>
      </div>
    </main>
  );
}
