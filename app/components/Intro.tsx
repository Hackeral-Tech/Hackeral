"use client";

import { useEffect, useState } from "react";

/**
 * The curtain.
 *
 * Shown once per browser session, before the landing page. It is a client overlay, so the
 * page underneath is already server-rendered and indexable; this only decides whether the
 * visitor sees the flourish. Reduced-motion users skip it entirely, and any click or key
 * dismisses it.
 */
export default function Intro() {
  const [phase, setPhase] = useState<"hidden" | "playing" | "leaving">("hidden");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (window.sessionStorage.getItem("hackeral:intro") === "1") return;
      window.sessionStorage.setItem("hackeral:intro", "1");
    } catch {
      /* private mode: play it anyway */
    }

    setPhase("playing");
    const leave = setTimeout(() => setPhase("leaving"), 2200);
    const done = setTimeout(() => setPhase("hidden"), 2850);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;
    const dismiss = () => setPhase("leaving");
    window.addEventListener("keydown", dismiss, { once: true });
    window.addEventListener("pointerdown", dismiss, { once: true });
    return () => {
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("pointerdown", dismiss);
    };
  }, [phase]);

  if (phase === "hidden") return null;

  return (
    <div className={`intro ${phase === "leaving" ? "intro--leaving" : ""}`} aria-hidden="true">
      <style>{`
        .intro {
          position: fixed; inset: 0; z-index: 200;
          display: grid; place-items: center;
          background: #0b0b0b; color: #fff;
          cursor: pointer;
        }
        .intro--leaving { animation: intro-lift 620ms cubic-bezier(.76,0,.24,1) forwards; }
        .intro__inner { width: min(1100px, 88vw); }
        .intro__kicker {
          margin: 0 0 18px; font-family: var(--font-mono, monospace);
          font-size: 11px; letter-spacing: .22em; text-transform: uppercase; color: #dafa9c;
          opacity: 0; animation: intro-in 520ms 60ms forwards;
        }
        .intro__line {
          margin: 0; font-size: clamp(34px, 6.4vw, 86px);
          line-height: .98; letter-spacing: -.04em; font-weight: 500;
          opacity: 0; transform: translateY(28px);
        }
        .intro__line:nth-child(2) { animation: intro-in 700ms 160ms forwards; }
        .intro__line:nth-child(3) { animation: intro-in 700ms 360ms forwards; }
        .intro__accent { position: relative; color: #dafa9c; white-space: nowrap; }
        .intro__accent::after {
          content: ""; position: absolute; left: 0; right: 0; bottom: .06em; height: .08em;
          background: #dafa9c; transform: scaleX(0); transform-origin: left;
          animation: intro-sweep 620ms 780ms cubic-bezier(.76,0,.24,1) forwards;
        }
        .intro__foot {
          margin: 26px 0 0; font-family: var(--font-mono, monospace);
          font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: rgba(255,255,255,.4);
          opacity: 0; animation: intro-in 600ms 900ms forwards;
        }
        @keyframes intro-in { to { opacity: 1; transform: translateY(0); } }
        @keyframes intro-sweep { to { transform: scaleX(1); } }
        @keyframes intro-lift { to { transform: translateY(-100%); } }
      `}</style>

      <div className="intro__inner">
        <p className="intro__kicker">Hackeral</p>
        <p className="intro__line">Welcome to the next</p>
        <p className="intro__line">
          generation of <span className="intro__accent">hackathon winners</span>
        </p>
        <p className="intro__foot">Nigeria · one calendar</p>
      </div>
    </div>
  );
}
