"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** The cities the directory actually covers, with rough centres for distance. */
const CITIES = [
  { slug: "lagos", lat: 6.5244, lon: 3.3792 },
  { slug: "abuja", lat: 9.0765, lon: 7.3986 },
  { slug: "kano", lat: 12.0022, lon: 8.592 },
  { slug: "port-harcourt", lat: 4.8156, lon: 7.0498 },
  { slug: "ibadan", lat: 7.3775, lon: 3.947 },
  { slug: "enugu", lat: 6.4584, lon: 7.5464 },
  { slug: "kaduna", lat: 10.5222, lon: 7.4383 },
  { slug: "benin-city", lat: 6.335, lon: 5.6037 },
];

/** Beyond this many degrees the nearest city is not really "near" (~300 km). */
const MAX_DISTANCE = 3;

export default function NearMe({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "locating" | "denied">("idle");

  const find = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("denied");
      return;
    }

    setState("locating");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const nearest = CITIES.map((city) => ({
          ...city,
          distance: Math.hypot(latitude - city.lat, longitude - city.lon),
        })).sort((a, b) => a.distance - b.distance)[0];

        /* If they are nowhere near Nigeria, show everything rather than a wrong city. */
        router.push(nearest && nearest.distance <= MAX_DISTANCE ? `/hackathons?near=${nearest.slug}` : "/hackathons");
      },
      () => setState("denied"),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 },
    );
  };

  return (
    <span className={`tw-inline-flex tw-flex-col tw-items-start tw-gap-1 ${className}`}>
      <button
        type="button"
        onClick={find}
        disabled={state === "locating"}
        className="tw-inline-flex tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-lime/30 tw-bg-lime/[0.07] tw-px-3.5 tw-py-2 tw-text-[13px] tw-font-medium tw-text-lime tw-transition-colors hover:tw-border-lime/60 hover:tw-bg-lime/[0.12] disabled:tw-opacity-60"
      >
        <span aria-hidden="true">◎</span>
        {state === "locating" ? "Finding you…" : "Calls near me"}
      </button>
      {state === "denied" && (
        <span className="tw-text-[11px] tw-text-white/40">
          Location is off — <a className="tw-underline" href="/hackathons">show every call</a>.
        </span>
      )}
    </span>
  );
}
