"use client";

import { useEffect, useState } from "react";
import { prefersStill } from "@/lib/frame.mjs";

const COUNT = 48;
const ORDER = [18, 5, 34, 12, 43, 23, 1, 37, 28, 8, 46, 15, 31, 20, 3, 40, 25, 10, 36, 45, 6, 29, 14, 22];

/**
 * A team of 48 dots. One by one they find their voice: whoever is speaking is
 * coral, whoever has spoken stays bright.
 */
export default function TeamChorus({ label, signals }) {
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (prefersStill()) return undefined;
    const timer = window.setInterval(() => setTurn((n) => (n + 1) % ORDER.length), 1500);
    return () => window.clearInterval(timer);
  }, []);

  const [team, line] = signals[turn % signals.length];
  const spoken = new Set(ORDER.slice(0, turn));
  return (
    <figure className="dx-panel tc" aria-label={label}>
      <div className="tc__grid" aria-hidden="true">
        {Array.from({ length: COUNT }, (_, i) => (
          <i key={i} className={i === ORDER[turn] ? "is-speaking" : spoken.has(i) ? "is-heard" : undefined} />
        ))}
      </div>
      <figcaption key={turn}><b>{team}</b><span>{line}</span></figcaption>
    </figure>
  );
}
