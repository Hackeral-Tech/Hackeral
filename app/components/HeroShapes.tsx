"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

/**
 * The hero shelf.
 *
 * A row of turned objects resting on a hairline at the bottom of the hero, where the
 * page used to run out of things to say. They float on their own, and on a fine
 * pointer you can pick one up, drag it and throw it: it glides, settles back into
 * line, and nudges whatever it lands next to.
 *
 * Deliberately achromatic. The lime on this page belongs to the button and the
 * wordmark, so the toys are bone, slate and graphite only. Everything is a
 * transform tween (no layout, no paint): GSAP core only, no plugins.
 */
const SHAPES = [
  { kind: "sphere", mat: "bone", w: 1, h: 1 },
  { kind: "pill", mat: "graphite", w: 1.5, h: 0.92 },
  { kind: "sphere", mat: "slate", w: 0.82, h: 0.82 },
  { kind: "ring", mat: "bone", w: 1.12, h: 1.12 },
  { kind: "squircle", mat: "chrome", w: 1.06, h: 1.06 },
  { kind: "bead", mat: "bone", w: 0.74, h: 1.32 },
  { kind: "sphere", mat: "chrome", w: 1.22, h: 1.22 },
  { kind: "ring", mat: "graphite", w: 0.86, h: 0.86 },
  { kind: "pill", mat: "bone", w: 1.32, h: 0.86 },
  { kind: "sphere", mat: "graphite", w: 0.92, h: 0.92 },
  { kind: "squircle", mat: "slate", w: 0.78, h: 0.78 },
] as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export default function HeroShapes() {
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    let disposed = false;
    let revert: (() => void) | undefined;

    import("gsap").then(({ gsap }) => {
      if (disposed) return;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const fine = window.matchMedia("(pointer: fine)").matches;

      const ctx = gsap.context(() => {
        const shapes = gsap.utils.toArray<HTMLElement>("[data-shape]", rail);

        /* entrance: a lift, centre outward, once. Transform only, so the row is
           visible even if the tween never gets a frame. */
        if (!reduced) {
          gsap.from(shapes, {
            y: 30,
            duration: 1.05,
            ease: "power3.out",
            stagger: { each: 0.045, from: "center" },
          });

          /* idle: the body breathes on its own layer, so it never fights the drag */
          shapes.forEach((el, i) => {
            const body = el.querySelector<HTMLElement>(".hshape__body");
            if (!body) return;
            gsap.to(body, {
              y: gsap.utils.random(-5, -1.5),
              duration: gsap.utils.random(3.6, 6.4),
              delay: i * 0.11,
              ease: "sine.inOut",
              yoyo: true,
              repeat: -1,
            });
            gsap.to(body, {
              rotate: gsap.utils.random(-2.4, 2.4),
              duration: gsap.utils.random(5.2, 8.6),
              delay: i * 0.19,
              ease: "sine.inOut",
              yoyo: true,
              repeat: -1,
            });
          });
        }

        if (!fine) return;

        for (const el of shapes) {
          const xTo = gsap.quickTo(el, "x", { duration: 0.28, ease: "power3.out" });
          const yTo = gsap.quickTo(el, "y", { duration: 0.28, ease: "power3.out" });

          let dragging = false;
          let pointerId = -1;
          let startX = 0;
          let originX = 0;
          let minX = 0;
          let maxX = 0;
          let lastX = 0;
          let lastT = 0;
          let velocity = 0;

          const onDown = (event: PointerEvent) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            dragging = true;
            pointerId = event.pointerId;
            el.setPointerCapture?.(event.pointerId);
            el.classList.add("is-dragging");
            el.style.zIndex = "20";

            gsap.killTweensOf(el);
            const current = Number(gsap.getProperty(el, "x")) || 0;
            originX = current;
            startX = event.clientX;
            lastX = event.clientX;
            lastT = performance.now();
            velocity = 0;

            /* how much room the piece has before it would leave the rail */
            const railBox = rail.getBoundingClientRect();
            const box = el.getBoundingClientRect();
            minX = originX + (railBox.left + 10 - box.left);
            maxX = originX + (railBox.right - 10 - box.right);

            gsap.to(el, { scale: 1.07, duration: 0.34, ease: "power3.out" });
          };

          const onMove = (event: PointerEvent) => {
            if (!dragging || event.pointerId !== pointerId) return;
            const now = performance.now();
            const dx = event.clientX - startX;
            const limit = Math.abs(maxX - minX) * 0.5;
            xTo(clamp(originX + dx, Math.min(minX, maxX), Math.max(minX, maxX)));
            yTo(clamp(-6 - Math.min(Math.abs(dx) * 0.05, 20) - Math.abs(dx) * 0.02, -30, -4));

            const dt = now - lastT;
            if (dt > 8) {
              velocity = (event.clientX - lastX) / dt;
              lastX = event.clientX;
              lastT = now;
            }
            void limit;
          };

          const release = () => {
            if (!dragging) return;
            dragging = false;
            el.classList.remove("is-dragging");
            el.style.removeProperty("z-index");

            const current = Number(gsap.getProperty(el, "x")) || 0;
            const glide = clamp(current + velocity * 240, Math.min(minX, maxX), Math.max(minX, maxX));

            gsap
              .timeline({ defaults: { overwrite: "auto" } })
              .to(el, { x: glide, y: 0, duration: 0.6, ease: "power3.out" }, 0)
              .to(el, { scale: 1, duration: 0.55, ease: "power3.out" }, 0)
              .to(el, { x: 0, duration: 1.2, ease: "power3.inOut" }, 0.4);

            /* whatever it lands beside gets pushed and drifts back */
            const landed = el.getBoundingClientRect();
            const centre = landed.left + landed.width / 2;
            for (const other of shapes) {
              if (other === el) continue;
              const box = other.getBoundingClientRect();
              const otherCentre = box.left + box.width / 2;
              const gap = otherCentre - centre;
              const reach = (landed.width + box.width) * 0.62;
              if (Math.abs(gap) > reach) continue;
              const push = Math.sign(gap) * (reach - Math.abs(gap)) * 0.55;
              gsap.killTweensOf(other);
              gsap
                .timeline()
                .to(other, { x: push, duration: 0.32, ease: "power2.out" })
                .to(other, { x: 0, duration: 1.25, ease: "power3.inOut" });
            }
            velocity = 0;
          };

          el.addEventListener("pointerdown", onDown);
          el.addEventListener("pointermove", onMove);
          el.addEventListener("pointerup", release);
          el.addEventListener("pointercancel", release);
          el.addEventListener("lostpointercapture", release);
        }
      }, rail);

      revert = () => ctx.revert();
    });

    return () => {
      disposed = true;
      revert?.();
    };
  }, []);

  return (
    <div className="hero-shelf" aria-hidden="true">
      <p className="hero-shelf__hint">Grab a shape and throw it</p>
      <div className="hero-shelf__rail" ref={railRef}>
        {SHAPES.map((shape, i) => (
          <div
            className="hshape"
            data-shape
            key={i}
            style={
              {
                "--w": shape.w,
                "--h": shape.h,
              } as CSSProperties
            }
          >
            <div className={`hshape__body kind-${shape.kind} mat-${shape.mat}`} />
          </div>
        ))}
      </div>
      <div className="hero-shelf__floor" />
    </div>
  );
}
