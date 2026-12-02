import Link from "next/link";
import {
  MAP_CITIES,
  MAP_H,
  MAP_REMOTE,
  MAP_ROUTES,
  MAP_W,
  NIGERIA_PATH,
} from "@/lib/nigeria";

export type MapCall = {
  city: string;
  closes: string;
  href: string;
};

type Live = { name: string; count: number; closes: string; href: string };

const pct = (value: number, total: number) => `${(value / total) * 100}%`;
const isRemote = (city: string) => city.trim().toLowerCase() === "remote";

/**
 * The country as a dot field, with one pin per city that has an open call.
 * Pins, counts and routes all read what the directory returned; the motion is
 * CSS only, so this stays a server component and rests under reduced motion.
 */
export default function NigeriaMap({ calls }: { calls: MapCall[] }) {
  const live = new Map<string, Live>();

  for (const call of calls) {
    if (isRemote(call.city)) continue;
    const key = call.city.trim().toLowerCase();
    if (!key) continue;
    const row = live.get(key);
    if (row) row.count += 1;
    else live.set(key, { name: call.city.trim(), count: 1, closes: call.closes, href: call.href });
  }

  const remoteCalls = calls.filter((call) => isRemote(call.city));
  const remoteCount = remoteCalls.length;
  const remote = remoteCalls[0];
  const cityCount = live.size;
  const liveIds = new Set(
    MAP_CITIES.filter((city) => live.has(city.name.toLowerCase())).map((city) => city.id),
  );

  /* the flag goes to the city carrying the most calls; Lagos holds the tie */
  const hub = [...MAP_CITIES]
    .filter((city) => liveIds.has(city.id))
    .sort((a, b) => {
      const diff = (live.get(b.name.toLowerCase())?.count ?? 0) - (live.get(a.name.toLowerCase())?.count ?? 0);
      if (diff !== 0) return diff;
      if (a.id === "lagos") return -1;
      if (b.id === "lagos") return 1;
      return 0;
    })[0];
  const hubId = hub?.id ?? "";

  const ordered = [...live.entries()].sort(([, a], [, b]) => {
    const diff = b.count - a.count;
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  });
  const shown = ordered.slice(0, 5);
  const hidden = ordered.length - shown.length;

  return (
    <section className="section map" id="map" aria-labelledby="map-h">
      <div className="wrap">
        <div className="map__grid">
          <div className="map__head">
            <p className="map__eyebrow">
              <i aria-hidden="true" />
              Across Nigeria
            </p>
            <h2 id="map-h">Where the calls are.</h2>
            <p className="map__lead">
              {cityCount > 0
                ? "One country, one calendar. Each pin is a city with a call open right now: hover a pin for the next deadline, or open the city page. Remote calls sit off the map."
                : "One country, one calendar. No call is open this moment: the map fills as organisers post, and as the engine verifies and publishes each listing."}
            </p>
          </div>

          <div className="map__body">
            <div className="map__index">
              <p className="map__index-label">
                <span>Open now</span>
                <span>
                  {calls.length} {calls.length === 1 ? "call" : "calls"}
                </span>
              </p>
              <ul>
                {shown.map(([key, row]) => (
                  <li key={key}>
                    <Link href={row.href}>
                      <i aria-hidden="true" />
                      <span className="map__index-name">{row.name}</span>
                      <span className="map__index-meta">{row.closes}</span>
                      <span className="map__index-n">{row.count}</span>
                    </Link>
                  </li>
                ))}
                {remoteCount > 0 && remote && (
                  <li>
                    <Link href={remote.href}>
                      <i aria-hidden="true" />
                      <span className="map__index-name">Remote</span>
                      <span className="map__index-meta">{remote.closes}</span>
                      <span className="map__index-n">{remoteCount}</span>
                    </Link>
                  </li>
                )}
                {hidden > 0 && (
                  <li>
                    <Link className="map__index-more" href="/hackathons">
                      <span>
                        And {hidden} more {hidden === 1 ? "city" : "cities"}
                      </span>
                      <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                        <path className="m-arrow__stem" d="M1 6h8" />
                        <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                      </svg>
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            <dl className="map__stats">
              <div>
                <dt>Open calls</dt>
                <dd>{calls.length}</dd>
              </div>
              <div>
                <dt>Cities</dt>
                <dd>{cityCount}</dd>
              </div>
              <div>
                <dt>Remote</dt>
                <dd>{remoteCount}</dd>
              </div>
            </dl>

            <Link className="link map__cta" href="/hackathons">
              Browse every open call
            </Link>
          </div>

          <div className="map__stage">
            <div className="map__bar" aria-hidden="true">
              <span>9.08&deg; N / 8.68&deg; E</span>
              <span>36 states + the FCT</span>
            </div>

            <div className="nga">
              {hub && (
                <span
                  className="nga__glow"
                  aria-hidden="true"
                  style={{ left: pct(hub.x, MAP_W), top: pct(hub.y, MAP_H) }}
                />
              )}

              <svg
                className="nga__svg"
                viewBox={`0 0 ${MAP_W} ${MAP_H}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <pattern id="nga-dots" width="13" height="13" patternUnits="userSpaceOnUse">
                    <circle cx="6.5" cy="6.5" r="1.15" fill="rgb(255 255 255 / 0.34)" />
                  </pattern>
                  <pattern id="nga-dots-lit" width="13" height="13" patternUnits="userSpaceOnUse">
                    <circle cx="6.5" cy="6.5" r="1.35" fill="rgb(218 250 156 / 0.6)" />
                  </pattern>
                  <clipPath id="nga-land">
                    <path d={NIGERIA_PATH} />
                  </clipPath>
                  <radialGradient id="nga-pool">
                    <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
                    <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                  </radialGradient>
                  <mask id="nga-pools" maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_W} height={MAP_H}>
                    <rect width={MAP_W} height={MAP_H} fill="#000000" />
                    {MAP_CITIES.filter((city) => liveIds.has(city.id)).map((city) => (
                      <circle key={city.id} cx={city.x} cy={city.y} r="120" fill="url(#nga-pool)" />
                    ))}
                  </mask>
                </defs>

                <path className="nga__coast" d={NIGERIA_PATH} />

                <g clipPath="url(#nga-land)">
                  <rect width={MAP_W} height={MAP_H} fill="url(#nga-dots)" />
                  <rect width={MAP_W} height={MAP_H} fill="url(#nga-dots-lit)" mask="url(#nga-pools)" />
                </g>

                <g className="nga__routes" fill="none">
                  {MAP_ROUTES.map((route, index) => {
                    const warm = liveIds.has(route.from) && liveIds.has(route.to);
                    return (
                      <g key={`${route.from}-${route.to}`} className={warm ? "nga__route is-warm" : "nga__route"}>
                        <path className="nga__route-line" d={route.d} pathLength={100} />
                        {warm && (
                          <path
                            className="nga__route-run"
                            d={route.d}
                            pathLength={100}
                            style={{ animationDelay: `${index * 1.15}s` }}
                          />
                        )}
                      </g>
                    );
                  })}

                  {remoteCount > 0 && (
                    <g className="nga__route is-warm">
                      <path className="nga__route-line is-remote" d={MAP_REMOTE.d} pathLength={100} />
                      <path
                        className="nga__route-run is-remote"
                        d={MAP_REMOTE.d}
                        pathLength={100}
                        style={{ animationDelay: "2.3s" }}
                      />
                    </g>
                  )}
                </g>
              </svg>

              {MAP_CITIES.map((city) => {
                const row = live.get(city.name.toLowerCase());
                const isLive = Boolean(row);
                const isHub = city.id === hubId;
                const className = ["nga-node", isLive ? "is-live" : "is-idle", isHub ? "is-hub" : ""]
                  .filter(Boolean)
                  .join(" ");
                const style = { left: pct(city.x, MAP_W), top: pct(city.y, MAP_H) };

                const dot = (
                  <>
                    {isLive && <span className="nga-node__ping" aria-hidden="true" />}
                    <span className="nga-node__dot" aria-hidden="true">
                      {isHub && (
                        <svg
                          className="nga-node__flag"
                          viewBox="0 0 30 22"
                          preserveAspectRatio="xMidYMid slice"
                          aria-hidden="true"
                        >
                          <rect width="10" height="22" fill="#008751" />
                          <rect x="10" width="10" height="22" fill="#f7f8f2" />
                          <rect x="20" width="10" height="22" fill="#008751" />
                        </svg>
                      )}
                    </span>
                  </>
                );

                if (!isLive || !row) {
                  return (
                    <span className={className} key={city.id} style={style} data-side={city.side} aria-hidden="true">
                      {dot}
                    </span>
                  );
                }

                return (
                  <Link
                    className={className}
                    key={city.id}
                    href={row.href}
                    style={style}
                    data-side={city.side}
                    aria-label={`${city.name}: ${row.count} open ${row.count === 1 ? "call" : "calls"}, ${row.closes.toLowerCase()}. Open the city page.`}
                  >
                    {dot}
                    <span className="nga-node__name">
                      {city.name}
                      {isHub && <span className="nga-node__ng">NG</span>}
                    </span>
                    <span className="nga-node__tip" aria-hidden="true">
                      <span className="nga-node__tip-name">{city.name}</span>
                      <span className="nga-node__tip-k">
                        {row.count} open {row.count === 1 ? "call" : "calls"}
                      </span>
                      <span className="nga-node__tip-d">{row.closes}</span>
                      <span className="nga-node__tip-go">
                        City page
                        <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                          <path className="m-arrow__stem" d="M1 6h8" />
                          <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                        </svg>
                      </span>
                    </span>
                  </Link>
                );
              })}

              {remoteCount > 0 && remote && (
                <Link
                  className="nga-node is-live is-remote"
                  href={remote.href}
                  style={{ left: pct(MAP_REMOTE.x, MAP_W), top: pct(MAP_REMOTE.y, MAP_H) }}
                  data-side="l"
                  aria-label={`Remote: ${remoteCount} open ${remoteCount === 1 ? "call" : "calls"}, ${remote.closes.toLowerCase()}.`}
                >
                  <span className="nga-node__ping" aria-hidden="true" style={{ animationDelay: "1.4s" }} />
                  <span className="nga-node__dot" aria-hidden="true" />
                  <span className="nga-node__name">Remote</span>
                  <span className="nga-node__tip" aria-hidden="true">
                    <span className="nga-node__tip-name">Remote</span>
                    <span className="nga-node__tip-k">
                      {remoteCount} remote {remoteCount === 1 ? "call" : "calls"}
                    </span>
                    <span className="nga-node__tip-d">{remote.closes}</span>
                    <span className="nga-node__tip-go">Open to builders anywhere</span>
                  </span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
