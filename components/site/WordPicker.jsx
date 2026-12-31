"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * Big words to choose from, a round photo that changes with them, and the dot
 * beside it. Used for coaches, goals and age groups.
 * items: [{ title, label, text, points, src, alt, position }]
 */
export default function WordPicker({ title, body, items, group, eyes = false, children }) {
  const [now, setNow] = useState(0);
  const item = items[now];
  return (
    <div className="dx-wrap dx-picker">
      <div className="dx-front">
        <h2 className="dx-h2">{title}</h2>
        {body && <p className="dx-lead">{body}</p>}
        <div className="dx-choice" role="group" aria-label={group || title}>
          {items.map((entry, i) => (
            <button key={entry.title} type="button" aria-pressed={i === now} onClick={() => setNow(i)}
              onPointerEnter={(event) => event.pointerType === "mouse" && setNow(i)}>{entry.title}</button>
          ))}
        </div>
        <div className="dx-picker__text" aria-live="polite">
          {item.label && <b>{item.label}</b>}
          {item.text && <p>{item.text}</p>}
          {item.points && <ul className="dx-ticks">{item.points.map((point) => <li key={point}>{point}</li>)}</ul>}
        </div>
        {children}
      </div>
      <div className="dx-pair">
        <div className="dx-pair__face">
          {items.map((entry, i) => (
            <Image key={entry.src} src={entry.src} alt={i === now ? entry.alt ?? entry.title : ""} width={760} height={760} loading="eager"
              sizes="(max-width: 620px) 88vw, 500px" className={i === now ? "is-now" : undefined}
              style={entry.position ? { objectPosition: entry.position } : undefined} />
          ))}
        </div>
        <span className="dot-seat" data-dot="" data-eyes={eyes ? "true" : undefined} />
      </div>
    </div>
  );
}
