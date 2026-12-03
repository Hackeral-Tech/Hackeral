"use client";

import { useEffect } from "react";

/**
 * Keeps the engine moving while someone is on the site.
 *
 * It runs on the client so a page render can never fail because of it. The endpoint does
 * the real rate limiting (one chain per two minutes, and one run at a time), so pinging
 * every ninety seconds from every open tab costs almost nothing: the first call starts a
 * chained pass, the rest are told to wait.
 */
export default function EngineTick() {
  useEffect(() => {
    let inFlight = false;

    const ping = () => {
      if (inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      fetch("/api/engine/tick/", { method: "POST", cache: "no-store", keepalive: true })
        .catch(() => undefined)
        .finally(() => {
          inFlight = false;
        });
    };

    ping();
    const timer = window.setInterval(ping, 90_000);
    return () => window.clearInterval(timer);
  }, []);

  return null;
}
