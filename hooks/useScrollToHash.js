"use client";

import { useEffect } from "react";

/**
 * Opens links such as /corporate-training#team-programs at the right place.
 * The page renders after the browser has already looked for the target, so the
 * browser's own jump can miss it. Closed <details> targets are opened too.
 */
export default function useScrollToHash() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return undefined;

    let frame;
    let attempts = 0;
    const scroll = () => {
      const target = document.getElementById(id);
      if (target) {
        if (target instanceof HTMLDetailsElement) target.open = true;
        target.scrollIntoView({ behavior: "instant", block: "start" });
      } else if (attempts < 30) {
        attempts += 1;
        frame = window.requestAnimationFrame(scroll);
      }
    };
    // Wait for the first paint, and for any state set from the same link.
    const timer = window.setTimeout(scroll, 120);

    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
    };
  }, []);
}
