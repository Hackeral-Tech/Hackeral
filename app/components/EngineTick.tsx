"use client";

import { useEffect } from "react";

/**
 * Asks the engine to advance once per browser session.
 *
 * It runs on the client so a page render can never fail because of it: whatever happens to
 * this request, the page the visitor asked for has already been delivered. The endpoint
 * enforces its own cooldown, so a hundred visitors still produce one pass.
 */
export default function EngineTick() {
  useEffect(() => {
    const key = "hackeral:engine-tick";
    try {
      const last = Number(window.sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last < 5 * 60_000) return;
      window.sessionStorage.setItem(key, String(Date.now()));
    } catch {
      /* private mode: tick anyway, the server still rate-limits */
    }

    try {
      void fetch("/api/engine/tick/", { method: "POST", keepalive: true }).catch(() => undefined);
    } catch {
      /* nothing to do */
    }
  }, []);

  return null;
}
