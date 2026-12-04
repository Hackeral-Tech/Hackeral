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
 * The country, lit up.
 *
 * This is a visual, not a readout: the counts below are a fixed illustration of what the
 * map looks like when the directory is full, so the section has life before the engine has
 * twenty calls. The city list on the left is the same illustration. Nothing here is read
 * from the database — the real numbers live on /hackathons and in the admin dashboard.
 */
const ACTIVITY: Record<string, { count: number; closes: string; delay: number }> = {
  lagos: { count: 4, closes: "closes 18 Jan", delay: 0 },
  abuja: { count: 4, closes: "closes 26 Jan", delay: 0.6 },
  kano: { count: 3, closes: "closes 2 Feb", delay: 1.2 },
  "port-harcourt": { count: 2, closes: "closes 9 Feb", delay: 0.3 },
  ibadan: { count: 2, closes: "closes 14 Feb", delay: 0.9 },
  enugu: { count: 2, closes: "closes 21 Feb", delay: 1.5 },
  kaduna: { count: 2, closes: "closes 28 Feb", delay: 0.45 },
  "benin-city": { count: 1, closes: "closes 6 Mar", delay: 1.05 },
  jos: { count: 1, closes: "closes 13 Mar", delay: 0.75 },
  sokoto: { count: 1, closes: "closes 20 Mar", delay: 1.35 },
  maiduguri: { count: 1, closes: "closes 27 Mar", delay: 0.15 },
  uyo: { count: 1, closes: "closes 3 Apr", delay: 1.65 },
};

export default function NigeriaMap(_props: { calls?: MapCall[] }) {
  const router = useRouter();
  const [hovered, setHovered] = useState<string | null>(null);

  const lit = useMemo(
    () =>
      MAP_CITIES.filter((city) => ACTIVITY[city.id])
        .map((city) => ({ ...city, ...ACTIVITY[city.id] }))
        .sort((a, b) => b.count - a.count),
    [],
  );

  const total = lit.reduce((sum, city) => sum + city.count, 0);
  const active = hovered ? lit.find((city) => city.id === hovered) : null;

  return (
    <section className="section tw-py-12 md:tw-py-20" aria-labelledby="map-h">
      <style>{`
        @keyframes hk-glow {
          0%, 100% { opacity: .45; }
          50% { opacity: .95; }
        }
        @keyframes hk-core {
          0%, 100% { opacity: .9; }
          50% { opacity: 1; }
        }
        .hk-glow { animation: hk-glow 4.5s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .hk-core { animation: hk-core 4.5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .hk-glow, .hk-core { animation: none; }
        }
      `}</style>

      <div className="wrap">
        <div className="tw-grid tw-items-center tw-gap-10 lg:tw-grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:tw-gap-14">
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
              Hover a city for its next deadline, click to open its calls.
            </p>

            <div className="tw-mt-7 tw-flex tw-flex-wrap tw-items-end tw-gap-8">
              {[
                ["Open calls", String(total)],
                ["Cities", String(lit.length)],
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
              {lit.slice(0, 6).map((city) => (
                <button
                  key={city.id}
                  type="button"
                  onMouseEnter={() => setHovered(city.id)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => router.push(`/hackathons?near=${city.id}`)}
                  className="tw-flex tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-0 tw-py-1.5 tw-text-left"
                >
                  <span className="tw-h-1.5 tw-w-1.5 tw-flex-none tw-rounded-full tw-bg-lime tw-shadow-[0_0_8px_1px_rgba(218,250,156,0.5)]" />
                  <span className="tw-flex-1 tw-text-[14px] tw-font-medium tw-text-white/80">{city.name}</span>
                  <span className="tw-text-[11.5px] tw-text-white/35">{city.closes}</span>
                  <span className="tw-w-5 tw-text-right tw-font-mono tw-text-[11.5px] tw-text-lime">{city.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="tw-relative">
            <svg
              viewBox={`0 0 ${MAP_W} ${MAP_H}`}
              className="tw-h-auto tw-w-full"
              role="img"
              aria-label="Map of Nigeria with cities that have open calls"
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
                  <stop offset="0%" stopColor="#dafa9c" stopOpacity="0.5" />
                  <stop offset="45%" stopColor="#dafa9c" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#dafa9c" stopOpacity="0" />
                </radialGradient>
              </defs>

              <path d={NIGERIA_PATH} fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.10)" strokeWidth="1.4" />
              <g clipPath="url(#map-clip)">
                <path d={NIGERIA_PATH} fill="url(#map-dots)" />
              </g>

              {MAP_ROUTES.map((route) => (
                <path
                  key={`${route.from}-${route.to}`}
                  d={route.d}
                  fill="none"
                  stroke="rgba(218,250,156,0.12)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
              ))}

              {lit.map((city) => {
                const isHover = hovered === city.id;
                const radius = 34 + city.count * 9 + (isHover ? 10 : 0);
                return (
                  <g
                    key={city.id}
                    onMouseEnter={() => setHovered(city.id)}
                    onClick={() => router.push(`/hackathons?near=${city.id}`)}
                    className="tw-cursor-pointer"
                    role="link"
                    aria-label={`${city.name}, ${city.count} open`}
                  >
                    <circle
                      className="hk-glow"
                      cx={city.x}
                      cy={city.y}
                      r={radius}
                      fill="url(#map-glow)"
                      style={{ animationDelay: `${city.delay}s` }}
                    />
                    <circle
                      className="hk-core"
                      cx={city.x}
                      cy={city.y}
                      r={city.count + (isHover ? 3.5 : 2)}
                      fill="#dafa9c"
                      style={{ animationDelay: `${city.delay}s` }}
                    />
                    <text
                      x={city.x + (city.side === "l" ? -14 : 14)}
                      y={city.y + 4}
                      textAnchor={city.side === "l" ? "end" : "start"}
                      className="tw-select-none"
                      style={{
                        fontSize: isHover ? 14 : 12.5,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        fill: isHover ? "#dafa9c" : "rgba(218,250,156,0.72)",
                        fontFamily: "ui-monospace, monospace",
                        transition: "font-size 160ms ease, fill 160ms ease",
                      }}
                    >
                      {city.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {active && (
              <div className="tw-pointer-events-none tw-absolute tw-left-2 tw-top-2 tw-rounded-xl tw-border tw-border-lime/25 tw-bg-[#121412]/95 tw-px-3 tw-py-2">
                <p className="tw-m-0 tw-text-[13px] tw-font-medium tw-text-white/90">{active.name}</p>
                <p className="tw-mb-0 tw-mt-0.5 tw-text-[11.5px] tw-text-lime">
                  {active.count} open · {active.closes}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
