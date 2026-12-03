import Link from "next/link";
import { NIGERIAN_STATES, ZONES, stateFor } from "@/lib/nigeria-states";

export type MapCall = {
  city: string;
  state?: string | null;
  closes: string;
  href: string;
};

/**
 * Where the calls are — by state.
 *
 * Earlier this was a pin map, which was misleading: one pin in Lagos looked like national
 * coverage, and a listing without a coordinate disappeared entirely. Every state now has a
 * tile, lit when it has an open call, so the picture is the coverage.
 */
export default function NigeriaMap({ calls }: { calls: MapCall[] }) {
  const byState = new Map<string, { count: number; closes: string; href: string }>();
  let remote = 0;

  for (const call of calls) {
    if (call.city.trim().toLowerCase() === "remote") {
      remote += 1;
      continue;
    }
    const state = stateFor(call.city, call.state);
    if (!state) continue;
    const entry = byState.get(state);
    if (entry) entry.count += 1;
    else byState.set(state, { count: 1, closes: call.closes, href: call.href });
  }

  const litStates = [...byState.entries()].sort((a, b) => b[1].count - a[1].count);
  const total = litStates.reduce((sum, [, entry]) => sum + entry.count, 0);

  return (
    <section className="section tw-py-16 md:tw-py-24" id="map" aria-labelledby="map-h">
      <div className="wrap">
        <div className="tw-grid tw-items-start tw-gap-12 lg:tw-grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:tw-gap-16">
          <div>
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-[11px] tw-uppercase tw-tracking-[0.18em] tw-text-lime/80">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" aria-hidden="true" />
              Across Nigeria
            </p>
            <h2
              id="map-h"
              className="tw-mb-4 tw-mt-3 tw-font-display tw-text-[clamp(34px,4vw,52px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]"
            >
              Where the calls are.
            </h2>
            <p className="tw-m-0 tw-max-w-[46ch] tw-text-[17px] tw-leading-relaxed tw-text-white/55">
              Every state is here. The ones lit up have a call open right now; remote calls sit
              outside the map.
            </p>

            <div className="tw-mt-9 tw-border-t tw-border-white/10 tw-pt-4">
              <div className="tw-flex tw-items-baseline tw-justify-between tw-font-mono tw-text-[10.5px] tw-uppercase tw-tracking-[0.16em] tw-text-white/40">
                <span>Open now</span>
                <span>
                  {total} {total === 1 ? "call" : "calls"}
                </span>
              </div>

              <ul className="tw-m-0 tw-mt-2 tw-grid tw-list-none tw-gap-0 tw-p-0">
                {litStates.length === 0 && (
                  <li className="tw-border-b tw-border-white/[0.07] tw-py-3 tw-text-[13px] tw-text-white/40">
                    No physical call is open this moment.
                  </li>
                )}
                {litStates.map(([state, entry]) => (
                  <li key={state} className="tw-flex tw-items-center tw-gap-3 tw-border-b tw-border-white/[0.07] tw-py-2.5">
                    <span className="tw-h-1.5 tw-w-1.5 tw-flex-none tw-rounded-full tw-bg-lime" aria-hidden="true" />
                    <span className="tw-flex-1 tw-text-[14.5px] tw-font-medium tw-text-white/85">{state}</span>
                    <span className="tw-text-[12px] tw-text-white/35">{entry.closes}</span>
                    <span className="tw-w-6 tw-text-right tw-font-mono tw-text-[12px] tw-text-lime">{entry.count}</span>
                  </li>
                ))}
                {remote > 0 && (
                  <li className="tw-flex tw-items-center tw-gap-3 tw-border-b tw-border-white/[0.07] tw-py-2.5">
                    <span className="tw-h-1.5 tw-w-1.5 tw-flex-none tw-rounded-full tw-bg-white/40" aria-hidden="true" />
                    <span className="tw-flex-1 tw-text-[14.5px] tw-font-medium tw-text-white/85">Remote</span>
                    <span className="tw-text-[12px] tw-text-white/35">anywhere</span>
                    <span className="tw-w-6 tw-text-right tw-font-mono tw-text-[12px] tw-text-white/60">{remote}</span>
                  </li>
                )}
              </ul>
            </div>

            <div className="tw-mt-6 tw-grid tw-grid-cols-3 tw-gap-4">
              {[
                ["Open calls", String(total)],
                ["States", String(litStates.length)],
                ["Remote", String(remote)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="tw-m-0 tw-font-display tw-text-[34px] tw-leading-none">{value}</p>
                  <p className="tw-mb-0 tw-mt-1.5 tw-font-mono tw-text-[10px] tw-uppercase tw-tracking-[0.16em] tw-text-white/35">
                    {label}
                  </p>
                </div>
              ))}
            </div>

            <Link
              href="/hackathons"
              className="tw-mt-7 tw-inline-flex tw-items-center tw-gap-2 tw-text-[14px] tw-font-medium tw-text-white tw-underline tw-decoration-lime/60 tw-underline-offset-4 hover:tw-text-lime"
            >
              Browse every open call →
            </Link>
          </div>

          <div className="tw-grid tw-gap-5">
            {ZONES.map((zone) => {
              const states = NIGERIAN_STATES.filter((state) => state.zone === zone);
              return (
                <div key={zone}>
                  <p className="tw-m-0 tw-font-mono tw-text-[9.5px] tw-uppercase tw-tracking-[0.18em] tw-text-white/30">
                    {zone}
                  </p>
                  <div className="tw-mt-2 tw-flex tw-flex-wrap tw-gap-1.5">
                    {states.map((state) => {
                      const entry = byState.get(state.name);
                      const lit = Boolean(entry);
                      return (
                        <span
                          key={state.name}
                          title={entry ? `${entry.count} open · ${entry.closes}` : "No open call"}
                          className={`tw-inline-flex tw-items-center tw-gap-1.5 tw-rounded-lg tw-border tw-px-2.5 tw-py-1.5 tw-text-[12px] ${
                            lit
                              ? "tw-border-lime/45 tw-bg-lime/[0.14] tw-font-medium tw-text-lime"
                              : "tw-border-white/[0.07] tw-bg-white/[0.02] tw-text-white/35"
                          }`}
                        >
                          {state.name}
                          {lit && (
                            <span className="tw-rounded-full tw-bg-lime/20 tw-px-1.5 tw-text-[10px] tw-text-lime">
                              {entry!.count}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
