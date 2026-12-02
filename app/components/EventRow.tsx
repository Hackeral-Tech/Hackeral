import Link from "next/link";
import { Hackathon, eventState, parts, shortDate } from "@/lib/events";

const dots = {
  open: "tw-h-[5px] tw-w-[5px] tw-rounded-full tw-bg-lime tw-shadow-[0_0_8px_1px_rgba(218,250,156,0.5)]",
  closing: "tw-h-[5px] tw-w-[5px] tw-rounded-full tw-bg-[#f5c76e]",
  live: "tw-h-[5px] tw-w-[5px] tw-rounded-full tw-bg-lime",
  closed: "tw-h-[5px] tw-w-[5px] tw-rounded-full tw-bg-white/30",
  finished: "tw-h-[5px] tw-w-[5px] tw-rounded-full tw-bg-white/30",
};

export default function EventRow({ event }: { event: Hackathon }) {
  const start = parts(event.start);
  const state = eventState(event);
  const closed = state.kind === "closed" || state.kind === "finished";
  const closeLabel = closed ? state.label : `Closes ${shortDate(event.deadline)}`;

  return (
    <Link
      href={`/event/${event.code}`}
      className="tw-group tw-grid tw-grid-cols-[54px_minmax(0,1fr)_20px] tw-items-center tw-gap-x-3.5 tw-border-b tw-border-white/10 tw-py-4 tw-no-underline tw-transition-colors hover:tw-bg-white/[0.025] md:tw-grid-cols-[64px_minmax(0,1fr)_128px_118px_22px] md:tw-gap-5 md:tw-py-[19px] md:tw-pr-2"
    >
      <span className="tw-grid tw-content-start tw-gap-0.5 tw-leading-none">
        <b className="tw-font-display tw-text-[26px] tw-font-normal tw-leading-none tw-tracking-[-0.03em]">
          {start.d}
        </b>
        <span className="tw-text-xs tw-text-white/55">{start.m}</span>
      </span>

      <span className="tw-grid tw-min-w-0 tw-gap-[3px]">
        <span
          className={`tw-text-lg tw-font-medium tw-leading-tight tw-tracking-[-0.01em] tw-transition-colors group-hover:tw-text-lime md:tw-text-xl ${closed ? "tw-text-white/55" : ""}`}
        >
          {event.title}
        </span>
        <span className="tw-text-[13px] tw-text-white/55">
          {event.format} · {event.teamSize} people · {event.tracks[0]}
        </span>
        <span className="tw-mt-1 tw-inline-flex tw-items-center tw-gap-1.5 tw-text-[11.5px] tw-text-white/55 md:tw-hidden">
          <i className={dots[state.kind]} />
          {closeLabel}
        </span>
      </span>

      <span className="tw-hidden tw-text-sm md:tw-block">{event.city}</span>

      <span className="tw-hidden tw-items-center tw-gap-1.5 tw-text-[12.5px] tw-text-white/55 md:tw-inline-flex">
        <i className={dots[state.kind]} />
        {closeLabel}
      </span>

      <span
        aria-hidden="true"
        className="tw-justify-self-end tw-text-white/45 tw-transition-all group-hover:tw-text-lime group-hover:tw-translate-x-0.5"
      >
        →
      </span>
    </Link>
  );
}
