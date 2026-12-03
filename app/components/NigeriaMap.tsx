"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MAP_CITIES, MAP_H, MAP_ROUTES, MAP_W, NIGERIA_PATH } from "@/lib/nigeria";

export type MapCall = {
  city: string;
  state?: string | null;
  closes: string;
  href: string;
};

/**
 * The country, with the cities we cover.
 *
 * Hover a pin for the nearest deadline; click a lit city to see its calls. The dots are
 * drawn from the same outline the rest of the brand uses, so the map is Nigeria rather
 * than a stock silhouette.
 */
export default function NigeriaMap({ calls }: { calls: MapCall[] }) {
  const router = useRouter();
  const [hovered, setHovered] = useState<string | null>(null);

  const byCity = useMemo(() => {
    const map = new Map<string, { count: number; closes: string; href: string }>();
    for (const call of calls) {
      const key = call.city.trim().toLowerCase();
      const entry = map.get(key);
      if (entry) entry.count += 1;
      else map.set(key, { count: 1, closes: call.closes, href: call.href });
    }
    return map;
  }, [calls]);

  const entryFor = (id: string, name: string) => byCity.get(id) ?? byCity.get(name.toLowerCase());
  const lit = MAP_CITIES.filter((city) => entryFor(city.id, city.name));
  const openCalls = lit.reduce((sum, city) => sum + (entryFor(city.id, city.name)?.count ?? 0), 0);
  const remote = calls.filter((call) => call.city.trim().toLowerCase() === "remote").length;
  const active = hovered ? MAP_CITIES.find((city) => city.id === hovered) : null;
  const activeEntry = active ? entryFor(active.id, active.name) : undefined;

  return (
    <section className="section tw-py-12 md:tw-py-20" aria-labelledby="map-h">
      <div className="wrap">
        <div className="tw-grid tw-items-center tw-gap-10 lg:tw-grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:tw-gap-14">
          <div>
            <p className="tw-m-0 tw-font-mono tw-text-[10.5px] tw-uppercase tw-tracking-[0.18em] tw-text-lime/75">
              Across Nigeria
            </p>
            <h2
              id="map-h"
              className="tw-mb-3 tw-mt-2 tw-font-display tw-text-[clamp(30px,3.6vw,44px)] tw-font-normal tw-leading-[1.03] tw-tracking-[-0.035em]"
            >
              Find a call near you.
            </h2>
            <p className="tw-m-0 tw-max-w-[42ch] tw-text-[15.5px] tw-leading-relaxed tw-text-white/50">
              Hover a city for its next deadline, click to open its calls. Remote calls sit outside
              the map.
            </p>

            <div className="tw-mt-7 tw-flex tw-flex-wrap tw-items-end tw-gap-8">
              {[
                ["Open calls", String(openCalls)],
                ["Cities", String(lit.length)],
                ["Remote", String(remote)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="tw-m-0 tw-font-display tw-text-[30px] tw-leading-none">{value}</p>
                  <p className="tw-mb-0 tw-mt-1 tw-font-mono tw-text-[9.5px] tw-uppercase tw-tracking-[0.16em] tw-text-white/35">
                    {label}
                  </p>
                </div>
              ))}
            </div>

            <div className="tw-mt-7 tw-grid tw-gap-0.5">
              {lit.length === 0 && (
                <p className="tw-m-0 tw-text-[13px] tw-text-white/40">No physical call is open this moment.</p>
              )}
              {lit.map((city) => {
                const entry = entryFor(city.id, city.name);
                return (
                  <button
                    key={city.id}
                    type="button"
                    onMouseEnter={() => setHovered(city.id)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => router.push(`/hackathons?near=${city.id}`)}
                    className="tw-flex tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-0 tw-py-1.5 tw-text-left"
                  >
                    <span className="tw-h-1.5 tw-w-1.5 tw-flex-none tw-rounded-full tw-bg-lime" />
                    <span className="tw-flex-1 tw-text-[14px] tw-font-medium tw-text-white/80">{city.name}</span>
                    <span className="tw-text-[11.5px] tw-text-white/35">{entry?.closes}</span>
                    <span className="tw-w-5 tw-text-right tw-font-mono tw-text-[11.5px] tw-text-lime">
                      {entry?.count ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="tw-relative">
            <svg
              viewBox={`0 0 ${MAP_W} ${MAP_H}`}
              className="tw-h-auto tw-w-full"
              role="img"
              aria-label="Map of Nigeria with the cities that have open calls"
              onMouseLeave={() => setHovered(null)}
            >
              <defs>
                <pattern id="map-dots" width="12" height="12" patternUnits="userSpaceOnUse">
                  <circle cx="1.4" cy="1.4" r="1.4" fill="rgba(255,255,255,0.16)" />
                </pattern>
                <clipPath id="map-clip">
                  <path d={NIGERIA_PATH} />
                </clipPath>
                <radialGradient id="map-glow">
                  <stop offset="0%" stopColor="#dafa9c" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#dafa9c" stopOpacity="0" />
                </radialGradient>
              </defs>

              <path
                d={NIGERIA_PATH}
                fill="rgba(255,255,255,0.025)"
                stroke="rgba(255,255,255,0.10)"
                strokeWidth="1.4"
              />
              <g clipPath="url(#map-clip)">
                <path d={NIGERIA_PATH} fill="url(#map-dots)" />
              </g>

              {MAP_ROUTES.map((route) => (
                <path
                  key={`${route.from}-${route.to}`}
                  d={route.d}
                  fill="none"
                  stroke="rgba(218,250,156,0.14)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
              ))}

              {MAP_CITIES.map((city) => {
                const entry = entryFor(city.id, city.name);
                const isLit = Boolean(entry);
                const isHover = hovered === city.id;
                return (
                  <g
                    key={city.id}
                    onMouseEnter={() => setHovered(city.id)}
                    onClick={() => router.push(isLit ? `/hackathons?near=${city.id}` : "/hackathons")}
                    className="tw-cursor-pointer"
                    role="link"
                    aria-label={`${city.name}${entry ? `, ${entry.count} open` : ""}`}
                  >
                    {isLit && <circle cx={city.x} cy={city.y} r={isHover ? 26 : 18} fill="url(#map-glow)" />}
                    <circle
                      cx={city.x}
                      cy={city.y}
                      r={isLit ? (isHover ? 6.5 : 5) : isHover ? 4.5 : 3}
                      fill={isLit ? "#dafa9c" : "rgba(255,255,255,0.35)"}
                      stroke={isHover ? "#0b0b0b" : "none"}
                      strokeWidth="1.5"
                    />
                    <text
                      x={city.x + (city.side === "l" ? -10 : 10)}
                      y={city.y + 4}
                      textAnchor={city.side === "l" ? "end" : "start"}
                      className="tw-select-none"
                      style={{
                        fontSize: 13,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        fill: isLit ? "rgba(218,250,156,0.9)" : "rgba(255,255,255,0.3)",
                        fontFamily: "ui-monospace, monospace",
                      }}
                    >
                      {city.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {active && (
              <div className="tw-pointer-events-none tw-absolute tw-left-2 tw-top-2 tw-rounded-xl tw-border tw-border-white/10 tw-bg-[#121412]/95 tw-px-3 tw-py-2">
                <p className="tw-m-0 tw-text-[13px] tw-font-medium tw-text-white/90">{active.name}</p>
                <p className="tw-mb-0 tw-mt-0.5 tw-text-[11.5px] tw-text-white/45">
                  {activeEntry ? `${activeEntry.count} open · ${activeEntry.closes}` : "No open call right now"}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
