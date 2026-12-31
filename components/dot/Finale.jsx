"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Stop from "@/components/dot/Stop";
import { clamp, mix, onFrame, pinProgress, prefersStill } from "@/lib/frame.mjs";
import { getReps, getServerReps, subscribeReps } from "@/lib/voice.mjs";

/**
 * The closing section: the dot at the end of the last sentence fills the
 * screen, and the words turn from quiet to loud.
 */
export default function Finale({ title, body, children, short = false, locale = "en" }) {
  const root = useRef(null);
  const reps = useSyncExternalStore(subscribeReps, getReps, getServerReps);

  useEffect(() => {
    const section = root.current;
    const stage = section.querySelector(".dot-finale__stage");
    const type = section.querySelector(".dot-finale__type");
    const [heading, over] = type.querySelectorAll("h2");
    const flood = section.querySelector(".dot-finale__flood");
    const seat = heading.querySelector("[data-dot]");
    const still = prefersStill();

    const fit = () => {
      const width = type.parentElement.clientWidth;
      const small = window.innerWidth <= 620;
      const words = heading.firstChild;
      const weight = heading.style.fontWeight;
      type.style.fontSize = "100px";
      heading.style.fontWeight = 800;
      heading.style.whiteSpace = "nowrap";
      const range = document.createRange();
      range.selectNodeContents(words);
      let widest = range.getBoundingClientRect().width + 34;
      if (small) {
        const text = words.textContent;
        const longest = Math.max(...text.split(" ").map((w) => w.length));
        widest = (widest * longest) / text.length + 46;
      }
      heading.style.whiteSpace = "";
      heading.style.fontWeight = weight;
      const lines = small ? words.textContent.split(" ").length : 1;
      const tallest = (window.innerHeight * (locale === "ar" ? 0.36 : 0.5)) / Math.max(1, lines * 0.8);
      type.style.fontSize = `${Math.min((width / widest) * 100, tallest)}px`;
    };

    const frame = () => {
      const p = pinProgress(section);
      if (p === null) return;
      const weight = String(Math.round(mix(200, 800, clamp(p / 0.5))));
      heading.style.fontWeight = weight;
      over.style.fontWeight = weight;
      const spread = clamp((p - 0.1) / 0.5);
      const from = seat.getBoundingClientRect();
      const frameBox = stage.getBoundingClientRect();
      const x = from.left + from.width / 2;
      const y = from.top + from.height / 2;
      const full = Math.hypot(window.innerWidth, window.innerHeight) * 2.3;
      const size = mix(from.width, full, still ? Math.round(spread) : spread ** 2.6);
      const on = p > 0.1;
      seat.dataset.away = on ? "true" : "false";
      flood.style.visibility = on ? "visible" : "hidden";
      flood.style.transform = `translate(${x - frameBox.left}px,${y - frameBox.top}px) scale(${size / 100})`;
      const box = over.getBoundingClientRect();
      over.style.clipPath = on ? `circle(${size / 2}px at ${x - box.left}px ${y - box.top}px)` : "circle(0)";
      section.classList.toggle("is-full", spread > 0.86);
    };

    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    const stop = onFrame(frame);
    return () => {
      stop();
      window.removeEventListener("resize", fit);
    };
  }, [title, locale]);

  return (
    <section ref={root} className={`dot-finale${short ? " dot-finale--short" : ""}`} data-pin>
      <div className="dot-finale__stage">
        <div className="dx-wrap dx">
          <div className="dot-finale__type">
            <h2><span>{title}</span><Stop halo={false} /></h2>
            <i className="dot-finale__flood" aria-hidden="true" />
            <h2 className="dot-finale__over" aria-hidden="true"><span>{title}</span></h2>
          </div>
          <div className="dot-finale__end">
            <p>{typeof body === "function" ? body(reps) : body}</p>
            <div className="dx-cta">{children}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
