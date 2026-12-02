"use client";

import { useEffect } from "react";

/** A lime dot field for the hero; the field brightens under the pointer and the
 *  sun/moon drift a few pixels with it. Everything rests on touch and reduced motion. */
export default function HeroAtmosphere() {
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(".hero");
    if (!hero) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    let tx = 0.5;
    let ty = 0.35;
    let x = tx;
    let y = ty;
    let raf = 0;

    const onMove = (event: PointerEvent) => {
      const rect = hero.getBoundingClientRect();
      tx = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      ty = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    };

    const onLeave = () => {
      tx = 0.5;
      ty = 0.35;
    };

    const tick = () => {
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      hero.style.setProperty("--hx", x.toFixed(3));
      hero.style.setProperty("--hy", y.toFixed(3));
      hero.style.setProperty("--hdx", ((x - 0.5) * 2).toFixed(3));
      hero.style.setProperty("--hdy", ((y - 0.5) * 2).toFixed(3));
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <>
      <div className="hero__dots" aria-hidden="true" />
      <div className="hero__pointer" aria-hidden="true" />
    </>
  );
}
