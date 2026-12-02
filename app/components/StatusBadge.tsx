import { EventState } from "@/lib/events";

const tone: Record<EventState["kind"], string> = {
  open: "tw-border-lime/30 tw-bg-lime/10 tw-text-lime",
  closing: "tw-border-[#f5c76e]/40 tw-bg-[#f5c76e]/10 tw-text-[#f5c76e]",
  live: "tw-border-lime tw-bg-lime tw-text-ink",
  closed: "tw-border-white/10 tw-bg-white/[0.04] tw-text-white/50",
  finished: "tw-border-white/10 tw-bg-white/[0.04] tw-text-white/50",
};

const dot = {
  open: "tw-bg-lime",
  closing: "tw-bg-[#f5c76e]",
  live: "tw-bg-ink",
  closed: "tw-bg-white/40",
  finished: "tw-bg-white/40",
};

export default function StatusBadge({ state }: { state: EventState }) {
  return (
    <span
      data-state={state.kind}
      className={`tw-inline-flex tw-h-[26px] tw-items-center tw-gap-2 tw-rounded-full tw-border tw-px-2.5 tw-text-[11.5px] tw-font-medium ${tone[state.kind]}`}
    >
      <i className={`tw-h-1.5 tw-w-1.5 tw-rounded-full ${dot[state.kind]}`} />
      {state.label}
    </span>
  );
}
