"use client";

import { useEffect } from "react";

/** The kit's runtime (nav, entrance, moment, hovers) runs after hydration so the
 *  pinned moment never moves DOM nodes React is about to claim. */
export default function KitBoot() {
  useEffect(() => {
    if (document.getElementById("kit-boot")) return;
    const s = document.createElement("script");
    s.id = "kit-boot";
    s.type = "module";
    s.src = "/assets/boot.js";
    document.body.appendChild(s);
  }, []);
  return null;
}
