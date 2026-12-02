"use client";

import { useEffect, useRef } from "react";

export default function CustomCursor() {
  const logo = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;

    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    let raf = 0;
    let shown = false;

    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;

      if (!shown) {
        shown = true;
        document.documentElement.classList.add("cursor-custom");
        logo.current?.classList.add("is-visible");
      }

      const target = event.target as HTMLElement | null;
      const interactive = target?.closest("a, button, [role='button'], summary");
      logo.current?.classList.toggle("is-active", Boolean(interactive));

      const typing = target?.closest("input, textarea, select");
      logo.current?.classList.toggle("is-hidden", Boolean(typing));
    };

    const onLeave = () => {
      shown = false;
      logo.current?.classList.remove("is-visible");
      document.documentElement.classList.remove("cursor-custom");
    };

    const onDown = () => logo.current?.classList.add("is-down");
    const onUp = () => logo.current?.classList.remove("is-down");

    const tick = () => {
      if (logo.current) {
        logo.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      }
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.documentElement.classList.remove("cursor-custom");
    };
  }, []);

  return (
    <div className="cursor" aria-hidden="true">
      <span className="cursor__logo" ref={logo}>
        <svg className="cursor__mark" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
          <path
            d="M8.5 7.5 H12.9 V13.7 H23.5 V24.5 H19.1 V17.9 H12.9 V24.5 H8.5 Z"
            fill="#dafa9c"
          />
          <circle cx="22.6" cy="8.4" r="3.1" fill="#dafa9c" />
        </svg>
      </span>
    </div>
  );
}
