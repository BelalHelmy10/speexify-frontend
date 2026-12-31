"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { clamp, easeInOut, mix, onFrame, prefersStill } from "@/lib/frame.mjs";
import { voice } from "@/lib/voice.mjs";

/**
 * The coral dot that travels down every public page. Any element with
 * `data-dot` is a seat; the dot rests on the seat being read and moves to the
 * next one as the visitor scrolls.
 *
 * data-dot=""      a seat with the soft halo
 * data-dot="bare"  no halo (inside a switch, a logo, a full card)
 * data-dot="mic"   the microphone, which also grows with the voice
 * data-pin         on a parent: the seat's section is pinned while scrolling
 */
export default function DotJourney() {
  const pathname = usePathname();
  const ref = useRef(null);

  useEffect(() => {
    const dot = ref.current;
    const root = document.documentElement;
    const still = prefersStill();
    let seats = [];
    let stops = [];
    let x0 = 0;
    let y0 = 0;
    let rush = 0;
    let queued = 0;

    const measure = () => {
      queued = 0;
      seats = [...document.querySelectorAll("[data-dot]")].filter((el) => el.getClientRects().length);
      const height = window.innerHeight;
      stops = seats.map((el) => {
        const pin = el.closest("[data-pin]");
        if (pin) {
          const top = pin.getBoundingClientRect().top + window.scrollY;
          return { land: top - height * 0.05, go: top + pin.offsetHeight - height * 0.98 };
        }
        const box = el.getBoundingClientRect();
        const y = box.top + box.height / 2 + window.scrollY;
        return { land: y - height * 0.74, go: y - height * 0.24 };
      });
      if (stops.length) {
        stops[0].land = -1e6;
        for (let i = 0; i < stops.length - 1; i += 1) {
          const here = stops[i];
          const next = stops[i + 1];
          if (next.land <= here.go) {
            const middle = (next.land + here.go) / 2;
            here.go = middle - height * 0.14;
            next.land = middle + height * 0.14;
          } else {
            here.go = Math.max(here.go, next.land - height * 0.85);
          }
        }
        // The first seat keeps its dot until the visitor really starts scrolling.
        if (stops.length > 1 && stops[0].go < height * 0.05) {
          stops[0].go = height * 0.05;
          stops[1].land = Math.max(stops[1].land, height * 0.3);
        }
        stops[stops.length - 1].go = 1e9;
      }
      root.classList.toggle("dot-live", stops.length > 0);
      dot.hidden = stops.length === 0;
    };
    const remeasure = () => {
      if (!queued) queued = requestAnimationFrame(measure);
    };

    const spot = (el) => {
      const box = el.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, d: box.width };
    };

    const move = (_now, elapsed) => {
      if (!stops.length) return;
      const y = window.scrollY;
      let i = 0;
      while (i < stops.length - 1 && y >= stops[i + 1].land) i += 1;
      let t = 0;
      if (i < stops.length - 1 && y > stops[i].go) {
        t = (y - stops[i].go) / (stops[i + 1].land - stops[i].go);
      }
      if (still) t = Math.round(t);
      if (!seats[i].isConnected) return remeasure();

      let { x, y: top, d } = spot(seats[i]);
      if (t > 0) {
        const next = spot(seats[i + 1]);
        const e = easeInOut(t);
        x = mix(x, next.x, e) + Math.sin(t * Math.PI * 2) * window.innerWidth * 0.06;
        top = mix(top, next.y, e);
        d = mix(d, next.d, e) * (1 - 0.4 * Math.sin(t * Math.PI));
      }
      const seat = seats[t > 0.5 ? i + 1 : i];
      const isMic = seat.dataset.dot === "mic" && t < 0.12;
      if (isMic) d *= 1 + voice.level * 0.3;

      const vx = x - x0;
      const vy = top - y0;
      x0 = x;
      y0 = top;
      const speed = Math.hypot(vx, vy) / Math.max(elapsed, 8);
      rush = mix(rush, t > 0 && !still ? clamp(speed / 5, 0, 0.5) : 0, 0.25);
      const angle = Math.atan2(vy, vx);
      dot.style.width = `${d.toFixed(1)}px`;
      dot.style.height = `${d.toFixed(1)}px`;
      dot.style.setProperty("--d", `${d.toFixed(0)}px`);
      dot.style.transform =
        `translate(${(x - d / 2).toFixed(1)}px,${(top - d / 2).toFixed(1)}px)` +
        (rush > 0.01
          ? ` rotate(${angle}rad) scale(${1 + rush},${1 - rush * 0.55}) rotate(${-angle}rad)`
          : "");
      dot.classList.toggle("is-mic", isMic);
      dot.classList.toggle("is-bare", seat.dataset.dot === "bare");
      dot.classList.toggle("is-away", seat.dataset.away === "true");
      dot.classList.toggle("is-eyed", seat.dataset.eyes === "true");
    };

    measure();
    const stopFrames = onFrame(move);
    const grow = new ResizeObserver(remeasure);
    grow.observe(document.body);
    const change = new MutationObserver(remeasure);
    change.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", remeasure);
    document.fonts?.ready.then(remeasure);

    return () => {
      stopFrames();
      grow.disconnect();
      change.disconnect();
      window.removeEventListener("resize", remeasure);
      cancelAnimationFrame(queued);
      root.classList.remove("dot-live");
    };
  }, [pathname]);

  return (
    <div ref={ref} className="dot-traveller" aria-hidden="true" hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
        <rect x="9" y="3" width="6" height="11" rx="3" fill="#fff" stroke="none" />
        <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
      </svg>
    </div>
  );
}
